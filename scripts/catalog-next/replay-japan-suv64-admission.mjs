// Fixed saved-input replay only. No supplier, host, repricing or storage writes.
import {createHash} from 'node:crypto';
import * as crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {build} from 'esbuild';
import {PROFILE as PREVIOUS_PROFILE,LIMIT as PREVIOUS_LIMIT,OBJECTS as PREVIOUS_OBJECTS,
 createSuv62Reader,checkedSuv62Bindings,validateSuv62Inputs,inspectSuv62SavedPage,takeSuv62Credentials}
 from './reconstruct-japan-suv62.mjs';

export const PROFILE=Object.freeze({...PREVIOUS_PROFILE,
 runtimeSha:'695385b1612ec5c0d37769b96e9874c4b324d3e8',
 runtimeTree:'00151825c92ec1c706b55c8989ec926bcf3b650c',
 failedRunId:'46300102539',failedRuntimeSha:'695385b1612ec5c0d37769b96e9874c4b324d3e8',
 powerObservedAt:'2026-11-29T19:51:43.663Z',plainObservedAt:'2026-11-29T19:51:32.308Z',
 replayAt:'2026-11-29T19:55:35.161Z',
 quarantineSha256:'a98f7d2da19079c34afec93c889b110673c96108e08d93e7e5d5c91678dc91d3'});
export const LIMIT=Object.freeze({...PREVIOUS_LIMIT,outputBytes:24*1024});
export const QUARANTINE='data/catalog/research/public-quote-quarantine-20260916.json';
// These three modules are pure functions/constants; type-only imports disappear.
// The first two come from the actual result filter, the third from the exact
// japanPreviewParameters selector. No engine execution or repricing is granted.
export const EXTRA_SOURCE_PATHS=Object.freeze([QUARANTINE,
 'packages/engine/src/calculation/calculateAvtocena.ts',
 'packages/engine/src/calculation/market-cost-policy.ts',
 'packages/engine/src/calculation/russiaCustoms.ts']);
export const OBJECTS=Object.freeze(PREVIOUS_OBJECTS.map((row,index)=>Object.freeze({...row,
 ...(index===4?{expectedObservedAt:PROFILE.powerObservedAt}:index===5?{expectedObservedAt:PROFILE.plainObservedAt}:{})})));
const errors=new Set(['arguments','runtime_pin_mismatch','runtime_source_changed','module_scope','module_limit','quarantine_binding',
 'query_binding_mismatch','saved_page_invalid','configuration_unavailable','deadline','transport_unavailable','input_missing',
 'object_limit','encoding_invalid','body_invalid','index_binding','editorial_invalid','directory_invalid','sql_binding_mismatch',
 'bundle_unavailable','compile_unavailable','admission_pipeline_mismatch','output_limit']);
class ReplayError extends Error{constructor(code,cause){super(code,{cause});this.code=code;}}
const need=(value,code)=>{if(!value)throw new ReplayError(code);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const safeCode=error=>errors.has(error?.code)?error.code:'compile_unavailable';
const checkTime=(deadline,now)=>need(Number.isFinite(now())&&now()<deadline,'deadline');
const exec=promisify(execFile);

// The transport already has exactly these six immutable capabilities. This
// wrapper deliberately does not accept object keys, URLs or extra reads.
export function createSuv64Reader(options){return createSuv62Reader(options);}
export const checkedSuv64Bindings=(values,profile=PROFILE)=>checkedSuv62Bindings(values,profile);

const ENTRY=String.raw`
import {createHash} from 'node:crypto';
import {ajesText,ajesCatalogQuery,ajesQuery,ajesSourceCacheSql} from './apps/web/lib/catalog/ajes-query.ts';
import {buildJapanPowerCandidatePlan,resolveJapanSourceSelection} from './apps/web/lib/catalog/japan-source-selection.ts';
import {buildJapanBodyCandidatePlan} from './apps/web/lib/catalog/japan-body-selection.ts';
import {applyAjesLotAdmission} from './apps/web/lib/catalog/ajes-admission.ts';
import {ajesOffer} from './apps/web/lib/catalog/ajes-offer.ts';
import {enrichJapanDrive} from './apps/web/lib/catalog/japan-drive.ts';
import {applyEncyclopediaCalculation} from './apps/web/lib/encyclopedia/calculation-index.ts';
import {hasEncyclopediaCalculationEvidence} from './apps/web/lib/encyclopedia/calculation-evidence.ts';
import {applyJapanFactoryFuel} from './apps/web/lib/encyclopedia/japan-fuel-reference.ts';
import {editorialHidden,applyCatalogEditorial} from './apps/web/lib/catalog/editorial.ts';
import {applyJapanOwnerSpecifications} from './apps/web/lib/catalog/japan-owner-specifications.ts';
import {applyJapanBodyEvidence} from './apps/web/lib/catalog/japan-body-evidence.ts';
import {catalogInventoryAgeDecision,catalogVehicleExcluded} from './apps/web/lib/catalog/inventory-admission.ts';
import {safePublicPricing} from './apps/web/lib/catalog/safe-public-pricing.ts';
import {ajesResultFilter} from './apps/web/lib/catalog/ajes-result-filter.ts';
import {catalogBodyType} from './apps/web/lib/catalog/pickup-body.ts';
import {japanLocalPowerHp,japanSupplierPower,japanUnknownPower} from './apps/web/lib/catalog/japan-source-power.ts';
import {japanPreviewParameters} from './apps/web/lib/catalog/japan-preview-parameters.ts';
const hash=value=>createHash('sha256').update(value).digest('hex');
const record=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>record(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const timestamp=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)?Date.parse(value):NaN;
const bodies=['suv','offroad','sedan','hatchback','wagon','minivan','coupe','convertible','pickup','van','unknown','other'];
const body=offer=>{const value=catalogBodyType(offer);return !value?'unknown':bodies.includes(value)?value:'other';};
const count=(rows,predicate)=>rows.reduce((total,row)=>total+Number(Boolean(predicate(row))),0);
const unique=rows=>new Set(rows.map(row=>row.id)).size;
const powerIdentity=offer=>JSON.stringify([japanLocalPowerHp(offer)??null,japanSupplierPower(offer)?.hp??null,japanUnknownPower(offer)]);
const filter=ajesResultFilter({market:'japan',bodyType:'suv',powerTo:'160',city:'Новокузнецк'});
function summary(rows){
 const bodyTypes=Object.fromEntries(bodies.map(label=>[label,0]));
 for(const row of rows)bodyTypes[body(row)]++;
 return {rows:rows.length,uniqueRows:unique(rows),bodyTypes,
  localPowerKnown:count(rows,row=>japanLocalPowerHp(row)!==undefined),
  supplierPowerKnown:count(rows,row=>!!japanSupplierPower(row)),powerUnknown:count(rows,japanUnknownPower),
  powerFilterMatches:count(rows,filter.matchesPower),
  knownPowerFilterMatches:count(rows,row=>!japanUnknownPower(row)&&filter.matchesPower(row)),
  suvPowerFilterMatches:count(rows,row=>body(row)==='suv'&&filter.matchesPower(row)),
  knownSuvPowerFilterMatches:count(rows,row=>body(row)==='suv'&&!japanUnknownPower(row)&&filter.matchesPower(row))};
}
function validDirectory(input,sql){
 const value=input.directory,rows=value?.models;
 if(!Number.isFinite(input.now)||!exact(value,['version','kind','policy','queryHash','observedAt','models','pages'])
  ||value.version!==1||value.kind!=='ajes-completed-model-directory-v1'||value.policy!=='japan-completed-model-directory-v1'
  ||value.queryHash!==hash(JSON.stringify(['japan-completed-model-directory-v1',sql]))
  ||Buffer.byteLength(JSON.stringify(value))>256*1024||!Array.isArray(rows)||!rows.length
  ||!Array.isArray(value.pages)||value.pages.length!==Math.floor(rows.length/500)+1
  ||rows.some(row=>!exact(row,['make','model','total'])||typeof row.make!=='string'||!row.make.trim()
   ||typeof row.model!=='string'||!row.model.trim()||!Number.isSafeInteger(row.total)||row.total<0)
  ||new Set(rows.map(row=>JSON.stringify([row.make,row.model]))).size!==rows.length)return false;
 let oldest=Infinity,observedAt='';
 for(let index=0;index<value.pages.length;index++){
  const page=value.pages[index],models=rows.slice(index*500,(index+1)*500),at=timestamp(page?.observedAt);
  if(!exact(page,['page','received','observedAt','modelsSha256','queryHash'])||page.page!==index+1
   ||page.received!==models.length||page.received!==(index===value.pages.length-1?rows.length%500:500)
   ||page.modelsSha256!==hash(JSON.stringify(models))||page.queryHash!==hash(sql.replace(/ limit 0,500$/,' limit '+index*500+',500'))
   ||!Number.isFinite(at)||at>input.now||input.now-at>=7*86400000)return false;
  if(at<oldest){oldest=at;observedAt=page.observedAt;}
 }
 return value.observedAt===observedAt;
}
export function reconstruct(input){
 const query=ajesCatalogQuery({market:'japan',page:'1',pageSize:'24',city:'Новокузнецк',powerTo:'160',yearFrom:'2008',yearTo:'2027'});
 const names={...query};delete names.page;delete names.pageSize;delete names.sort;delete names.powerFrom;delete names.powerTo;
 names.sourceModelCandidates=true;
 const directorySql=ajesQuery({...names,aggregate:'models'},input.index).sql;
 const base={directorySqlSha256:hash(directorySql),directoryCacheHash:hash(JSON.stringify(['japan-completed-model-directory-v1',directorySql]))};
 if(!validDirectory(input,directorySql))return {...base,status:'directory_invalid'};
 const power=buildJapanPowerCandidatePlan({powerTo:query.powerTo,index:input.index,editorial:input.editorial});
 const plan=resolveJapanSourceSelection({power,sourceModels:input.directory.models,directoryComplete:true});
 if(!plan.selection)return {...base,status:'plan_unresolved'};
 const powerSql=ajesQuery({...query,sourceSelection:plan.selection,sourceSelectionMode:'literal',sourcePhase:'k'},input.index).sql;
 const plainSql=ajesQuery(query,input.index).sql;
 const binding=(role,sql)=>{const cacheSha256=hash(ajesSourceCacheSql(sql));return {role,querySha256:hash(sql),cacheSha256,slot:parseInt(cacheSha256.slice(0,8),16)%128};};
 const savedPageBindings=[binding('powerList',powerSql),binding('plainList',plainSql)];
 if(powerSql.includes('(1=1)'))return {...base,status:'unbounded_predicate'};
 const result={...base,status:'compiled',savedPageBindings,
  directoryRows:input.directory.models.length,directoryPages:input.directory.pages.length,
  directoryContentSha256:hash(JSON.stringify(input.directory)),editorialContentSha256:hash(JSON.stringify(input.editorial)),
  sqlBytes:Buffer.byteLength(powerSql),sqlSha256:hash(powerSql)};
 if(!input.sourceSchemas)return result;
 // Admission depends on the exact saved power rows, not on the optional
 // historical plain-page schema witness. Never substitute a newer schema.
 const admitted={...result,...(input.admissionItems?{admissionReplay:replay(input)}:{}),
  plainSchemaReplayed:input.plainSchemaReplayed===true,
  noCaseBaselineMatches:null,noCaseSqlSha256:null,bodyPlanComplete:null,observedBodySourceField:null,
  noCaseReconstructionStatus:'plain_schema_unavailable'};
 if(!admitted.plainSchemaReplayed)return admitted;
 try{
  const bodyPlan=buildJapanBodyCandidatePlan({selection:'suv',index:input.index,editorial:input.editorial,
   observedSourceFields:input.sourceSchemas.plainList,yearFrom:query.yearFrom,yearTo:query.yearTo});
  const full=resolveJapanSourceSelection({power,body:bodyPlan,sourceModels:input.directory.models,directoryComplete:true});
  if(!full.selection)return {...admitted,noCaseReconstructionStatus:'plan_unresolved'};
  const selection={...full.selection};if(!bodyPlan.complete)delete selection.body;
  const noCaseSql=ajesQuery({...query,sourceSelection:selection,sourceSelectionMode:'literal',sourcePhase:'k'},input.index).sql;
  return {...admitted,noCaseBaselineMatches:noCaseSql===powerSql,noCaseSqlSha256:hash(noCaseSql),
   bodyPlanComplete:bodyPlan.complete,observedBodySourceField:!!bodyPlan.sourceBody,noCaseReconstructionStatus:'compiled'};
 }catch{return {...admitted,noCaseReconstructionStatus:'compile_unavailable'};}
}
function replay(input){
 const items=input.admissionItems,observedAt=input.admissionObservedAt;
 if(!Array.isArray(items)||items.length!==24||!items.every(record)||!Number.isFinite(timestamp(observedAt))
  ||!Number.isSafeInteger(input.admissionNow)||Date.now()!==input.admissionNow)throw Error('admission_input_invalid');
 const before=JSON.stringify(items),snapshot={editorial:input.editorial,calculationIndex:input.index};
 const stages=Object.fromEntries(['source','drive','annual','factoryFuel','editorial','owner','bodyEvidence','admitted',
  'publicSafety','powerEligible','knownPhase','bodyFiltered'].map(name=>[name,[]]));
 const exclusions={constructionFailures:0,editorialHidden:0,inventoryExcluded:0,vehicleExcluded:0};
 const fields=['id','make','model','year','finalPriceJpy','currency','chassisCode','sourcePower','sourceBody','sourceFuel','engineCc','sourceTransmission','sourceDrive'];
 const missingInputs=Object.fromEntries(fields.map(field=>[field,count(items,row=>row[field]===undefined||row[field]===null||row[field]===''||row[field]===0)]));
 const inputIds=items.filter(row=>typeof row.id==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(row.id)).map(row=>row.id);
 let authorityMismatches=0,bodyEvidenceChangedPower=0,bodyLostAtSafety=0,bodyGainedAtSafety=0;
 for(const lot of items){
  const rate={currency:'JPY',cbrRate:1,nominal:1,effectiveRate:1,rateDate:observedAt,rateSource:'cbr',
   sourcePrice:lot.finalPriceJpy,sourcePriceRub:lot.finalPriceJpy};
  let source;
  try{source=ajesOffer(lot,rate,observedAt);}catch{exclusions.constructionFailures++;continue;}
  stages.source.push(source);
  const drive=enrichJapanDrive(source,input.index);stages.drive.push(drive);
  const annual=applyEncyclopediaCalculation(drive,input.index);stages.annual.push(annual);
  const fuel=applyJapanFactoryFuel(annual);stages.factoryFuel.push(fuel);
  const authoritative=applyAjesLotAdmission(lot,rate,observedAt,snapshot);
  let expected=null;
  if(editorialHidden(fuel,input.editorial))exclusions.editorialHidden++;
  else{
   const editorial=applyCatalogEditorial(fuel,input.editorial);stages.editorial.push(editorial);
   const owner=applyJapanOwnerSpecifications(editorial);stages.owner.push(owner);
   const enriched=applyJapanBodyEvidence(owner);stages.bodyEvidence.push(enriched);
   if(powerIdentity(owner)!==powerIdentity(enriched))bodyEvidenceChangedPower++;
   const age=catalogInventoryAgeDecision(enriched),excluded=catalogVehicleExcluded(enriched);
   if(!age.eligible)exclusions.inventoryExcluded++;if(excluded)exclusions.vehicleExcluded++;
   if(age.eligible&&!excluded)expected=enriched;
  }
  if(JSON.stringify(authoritative)!==JSON.stringify(expected))authorityMismatches++;
  if(authoritative)stages.admitted.push(authoritative);
 }
 if(authorityMismatches)throw Error('admission_pipeline_mismatch');
 for(const offer of stages.admitted){
  const safe=safePublicPricing(offer);stages.publicSafety.push(safe);
  if(body(offer)==='suv'&&body(safe)!=='suv')bodyLostAtSafety++;
  if(body(offer)!=='suv'&&body(safe)==='suv')bodyGainedAtSafety++;
  if(filter.matchesPower(safe)){stages.powerEligible.push(safe);
   if(!japanUnknownPower(safe)){stages.knownPhase.push(safe);if(filter.matches(safe))stages.bodyFiltered.push(safe);}}
 }
 // Exact selector from ajes-catalog.ts; no call to the selected pricing path.
 const pricing=stages.knownPhase.filter(offer=>{
  if(offer.powerHp!=null&&hasEncyclopediaCalculationEvidence(offer))return true;
  try{const parameters=japanPreviewParameters(offer);return parameters.powerHp!=null||parameters.vehicleCategory==='N1';}catch{return false;}
 });
 return {kind:'japan-suv64-admission-replay-v1',completed:true,rows:items.length,sourcePhase:'k',
  replayClock:new Date(input.admissionNow).toISOString(),sourceObservedAt:observedAt,
  admissionAuthority:'actual_applyAjesLotAdmission_from_pinned_runtime',authorityMismatches,
  stages:Object.fromEntries(Object.entries(stages).map(([name,rows])=>[name,summary(rows)])),exclusions,missingInputs,
  validInputIdentities:inputIds.length,uniqueInputIdentities:new Set(inputIds).size,
  duplicateInputIdentities:inputIds.length-new Set(inputIds).size,invalidInputIdentities:items.length-inputIds.length,
  uniqueEligibleKnownSuv:unique(stages.bodyFiltered),duplicateEligibleKnownSuv:stages.bodyFiltered.length-unique(stages.bodyFiltered),
  bodyEvidenceChangedPower,bodyLostAtSafety,bodyGainedAtSafety,savedItemsUnchanged:JSON.stringify(items)===before,
  pricingEligible:pricing.length,bodyPricingEligible:count(pricing,row=>body(row)==='suv'&&filter.matches(row)),
  pricingSelectorEvaluated:true,publicSafetyReplayed:true,pricingNotPerformed:true,repricingPerformed:false,
  publicProjectionReplayed:false,displayIdentityReplayed:false,actualCurrencyRateReplayed:false,
  ratePurpose:'synthetic_unit_rate_for_classification_only',
  boundary:'after_actual_admission_public_safety_and_nonprice_filters_before_repricing_public_projection',
  completeVisiblePageProved:false,continuationProved:false};
}
`;
const ioStub='const denied=()=>{throw Error("readonly_io_denied")}; export const getJsonStorage=denied,getDataRoot=denied,readDataJson=denied,mutateDataJson=denied; export default new Proxy({}, {get:()=>denied});';
const asyncStub='const denied=()=>{throw Error("readonly_io_denied")}; export class AsyncLocalStorage {getStore(){return denied()} run(){return denied()} enterWith(){return denied()} disable(){return denied()}}';
export async function bundleSuv64Compiler({readSource,files,deadline=Date.now()+LIMIT.totalMs,now=Date.now}){
 need(typeof readSource==='function'&&files instanceof Set,'module_scope');
 let modules=0,bytes=0;const cache=new Map();
 try{
  const compiled=await build({stdin:{contents:ENTRY,sourcefile:'suv64-entry.ts',loader:'ts'},bundle:true,platform:'node',
   format:'cjs',write:false,logLevel:'silent',treeShaking:true,tsconfigRaw:{},plugins:[{name:'fixed-suv64-no-io',setup(b){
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
  const sourceAudit={modules,sourceBytes:bytes,bundleBytes:Buffer.byteLength(source),bundleSha256:hash(source),
   quarantineSha256:hash(cache.get(QUARANTINE)),extraSourcePaths:EXTRA_SOURCE_PATHS.filter(file=>cache.has(file))};
  const module={exports:{}};
  const context=vm.createContext({module,exports:module.exports,Buffer,URL,URLSearchParams,TextEncoder,TextDecoder,
   replayNow:now(),require:name=>{need(name==='node:crypto','module_scope');return crypto;}},{codeGeneration:{strings:false,wasm:false}});
  new vm.Script('{const NativeDate=Date;globalThis.Date=class Date extends NativeDate {constructor(...args){super(...(args.length?args:[globalThis.replayNow]))} static now(){return globalThis.replayNow}}}')
   .runInContext(context,{timeout:LIMIT.compileMs});
  new vm.Script(source,{filename:'pinned-suv64-replay'}).runInContext(context,{timeout:LIMIT.compileMs});
  need(typeof module.exports.reconstruct==='function','bundle_unavailable');
  return {sourceAudit,compile(input){
   checkTime(deadline,now);need(Number.isSafeInteger(input?.now),'compile_unavailable');
   context.replayInput=input;context.replayNow=Number.isSafeInteger(input.admissionNow)?input.admissionNow:input.now;
   try{return new vm.Script('module.exports.reconstruct(replayInput)').runInContext(context,{timeout:Math.max(1,Math.min(LIMIT.compileMs,deadline-now()))});}
   catch(error){throw new ReplayError(error?.message==='admission_pipeline_mismatch'?'admission_pipeline_mismatch':'compile_unavailable');}
   finally{delete context.replayInput;}
  }};
 }catch(error){if(error instanceof ReplayError)throw error;throw new ReplayError('bundle_unavailable',error);}
}
export async function prepareSuv64Runtime(runtimeRoot,{deadline=Date.now()+LIMIT.totalMs,now=Date.now}={}){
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
 const compiler=await bundleSuv64Compiler({files,deadline,now,readSource:file=>git(['show',PROFILE.runtimeSha+':'+file])});
 await verify();return compiler;
}
export function inspectSuv64SavedPage(saved,binding,{expectedObservedAt,now}){
 const inspected=inspectSuv62SavedPage(saved,binding,{expectedObservedAt,now});
 const candidates=[saved,...(Array.isArray(saved?.previous)?saved.previous:[])];
 const value=candidates.find(row=>row?.hash===binding.cacheSha256)?.value;
 const report={...inspected.report,freshAtRead:inspected.report.found&&now-Date.parse(inspected.report.observedAt)>=0
  &&now-Date.parse(inspected.report.observedAt)<30*60000,
  freshAtReplay:inspected.report.found&&Date.parse(PROFILE.replayAt)-Date.parse(inspected.report.observedAt)>=0
  &&Date.parse(PROFILE.replayAt)-Date.parse(inspected.report.observedAt)<30*60000};
 const unavailable=value=>{
  const {sourceFields,sourceFieldCount,unknownSourceFieldCount,bodyTypePresent,...metadata}=value;
  return {...metadata,sourceSchemaReplayed:false};
 };
 if(inspected.report.schemaUsable&&(value?.stale!==false||value?.partial===true)){
  return {report:unavailable({...report,status:'stale_or_partial',schemaUsable:false})};
 }
 if(!inspected.report.schemaUsable)return {report:unavailable(report)};
 return {...inspected,report:{...report,sourceSchemaReplayed:true}};
}
export async function collectSuv64Replay({readObject,compiler,deadline,now=Date.now},profile=PROFILE){
 const inputs={};
 for(const {role} of OBJECTS.slice(0,4)){checkTime(deadline,now);inputs[role]=await readObject(role);}
 const input=validateSuv62Inputs(inputs,profile);
 const base=compiler.compile({...input,now:now()});
 need(base?.status==='compiled'&&base.directorySqlSha256===profile.directorySqlSha256
  &&base.directoryCacheHash===profile.directoryCacheHash,'sql_binding_mismatch');
 const bindings=checkedSuv64Bindings(base.savedPageBindings,profile);readObject.bindSavedPages(base.savedPageBindings);
 const savedPages=[],sourceSchemas={};let admissionItems;
 for(const [index,binding]of bindings.entries()){
  checkTime(deadline,now);
  const result=inspectSuv64SavedPage(await readObject(binding.role),binding,{expectedObservedAt:OBJECTS[index+4].expectedObservedAt,now:now()});
  savedPages.push(result.report);sourceSchemas[binding.role]=result.fields;
  if(binding.role==='powerList')admissionItems=result.admissionItems;
 }
 const plainSchemaReplayed=savedPages[1]?.schemaUsable===true;
 if(!admissionItems)return {completed:false,status:'exact_power_page_unavailable',plainSchemaReplayed,savedPages};
 const result=compiler.compile({...input,now:now(),sourceSchemas,admissionItems,
  plainSchemaReplayed,admissionObservedAt:profile.powerObservedAt,admissionNow:Date.parse(profile.replayAt)});
 need(result?.status==='compiled'&&JSON.stringify(result.savedPageBindings)===JSON.stringify(base.savedPageBindings)
  &&result.admissionReplay?.completed===true,'compile_unavailable');
 return {...result,completed:true,status:'replayed',completionScope:'exact_power_page_admission_only',
  plainSchemaReplayed,savedPages,sourceAudit:compiler.sourceAudit};
}
export function boundSuv64Report(report){
 if(Buffer.byteLength(JSON.stringify(report)+'\n')<=LIMIT.outputBytes)return report;
 return {version:1,kind:'japan-suv64-saved-admission-v1',runtimeSha:PROFILE.runtimeSha,completed:false,status:'output_limit',
  sourceVerified:report.sourceVerified===true,objectGets:Number.isSafeInteger(report.objectGets)?report.objectGets:0,
  supplierRequests:0,hostRequests:0,storageWrites:0,bucketListings:0,historyReads:0};
}
export async function replayJapanSuv64(runtimeRoot,{environment=process.env,fetcher=globalThis.fetch,now=Date.now}={}){
 const report={version:1,kind:'japan-suv64-saved-admission-v1',runtimeSha:PROFILE.runtimeSha,runtimeTree:PROFILE.runtimeTree,
  failedRunId:PROFILE.failedRunId,completed:false,status:'unavailable',sourceVerified:false,
  attribution:'current_saved_facts_with_exact_release64_power_observation',originalRequestInputsAttested:false,
  historicalInputSnapshotVerified:false,inventoryCoverageVerified:false,completeVisiblePageProved:false,
  sourceScope:'one_exact_baseline_k_page_with_optional_historical_plain_schema_witness',observedAt:new Date(now()).toISOString(),
  objectGets:0,acceptedResponseBytes:0,decodedBytes:0,supplierRequests:0,hostRequests:0,storageWrites:0,bucketListings:0,historyReads:0};
 const deadline=now()+LIMIT.totalMs;
 try{
  const credentials=takeSuv62Credentials(environment);
  const compiler=await prepareSuv64Runtime(runtimeRoot,{deadline,now});report.sourceVerified=true;
  const readObject=createSuv64Reader({environment:credentials,fetcher,now,deadline,counters:report});
  Object.assign(report,await collectSuv64Replay({readObject,compiler,deadline,now}));
 }catch(error){report.status=safeCode(error);}
 return boundSuv64Report(report);
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 try{
  need(process.argv.length===3,'arguments');
  const report=await replayJapanSuv64(path.resolve(process.argv[2]));process.stdout.write(JSON.stringify(report)+'\n');
  if(!report.completed)process.exitCode=1;
 }catch(error){process.stdout.write(JSON.stringify({version:1,kind:'japan-suv64-saved-admission-v1',completed:false,
  status:safeCode(error),supplierRequests:0,hostRequests:0,storageWrites:0})+'\n');process.exitCode=1;}
}
