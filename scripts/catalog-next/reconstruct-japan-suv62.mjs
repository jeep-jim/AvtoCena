// Reconstruct bytes only. No supplier/host calls, application startup or storage writes.
import {createHash, createHmac} from 'node:crypto';
import * as crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {gunzipSync} from 'node:zlib';
import {build} from 'esbuild';

export const PROFILE = Object.freeze({
  runtimeSha: 'e4a435f81adbc80c685850be587fd684e1082372',
  runtimeTree: '785121def629bbde740971e047afd83495f1340e',
  bindingReleaseSha: '83ff17075e9188dcf227c8752dc064248d5f42e0',
  indexDigest: 'bf2c72cb7a260ef093c0a43c2b0dad9c4c9094a4d6dc3811dd0d7f7626b0d72b',
  directorySqlSha256: 'b8ca04002358cc6bc7b5b07e9c660bbefc8b5cf93354f386b5c281ae0c8ec174',
  directoryCacheHash: '3ca7d59547abc601810781b28d23f2e8cd205aeafdae5890737e6c8b19440bcd',
  failedRunId: '46284942532',
  failedRuntimeSha: 'e4a435f81adbc80c685850be587fd684e1082372',
  powerQuerySha256: '5ecccf08f4189b1455e01a305e0a4d49e52bee058b8fdb2845ceef66a54f42a8',
  powerCacheSha256: '2801f31dc08e53bb44a5423c43d211ca9a5c666e585624acc37bf69f8f54a1a0',
  plainQuerySha256: '7f7b34136741cb10d915f31a7c897911d2cc043923aa38faa40a2af6c8bf7398',
  plainCacheSha256: '5bfd43524f9b1eb82c7537f4d56c4ee0820122836cae0f738ef01a55a6da5b43',
});
export const LIMIT = Object.freeze({objects: 6, totalMs: 180_000, requestMs: 30_000,
  bindingBytes: 256 * 1024, indexBytes: 256 * 1024 * 1024, editorialBytes: 8 * 1024 * 1024,
  modules: 192, moduleBytes: 2 * 1024 * 1024, sourceBytes: 8 * 1024 * 1024,
  bundleBytes: 2 * 1024 * 1024, compileMs: 5000, sqlBytes: 16 * 1024, outputBytes: 32 * 1024,
  bodyReads: 65_536});
export const OBJECTS = Object.freeze([
  Object.freeze({role: 'binding', key: `knowledge/encyclopedia/calculation-releases/${PROFILE.bindingReleaseSha}.json`, maxBytes: LIMIT.bindingBytes}),
  Object.freeze({role: 'index', key: `knowledge/encyclopedia/calculation-indexes/${PROFILE.indexDigest}.json`, maxBytes: LIMIT.indexBytes}),
  Object.freeze({role: 'editorial', key: 'catalog-editorial/current.json', maxBytes: LIMIT.editorialBytes}),
  Object.freeze({role: 'directory', key: 'catalog/partner-cache/ajes/queries/directories/completed-models-5.json', maxBytes: 256 * 1024}),
  Object.freeze({role: 'powerList', querySha256: PROFILE.powerQuerySha256, expectedObservedAt: '2026-11-29T16:53:29.144Z', maxBytes: 256 * 1024}),
  Object.freeze({role: 'plainList', querySha256: PROFILE.plainQuerySha256, expectedObservedAt: '2026-11-29T16:30:44.891Z', maxBytes: 256 * 1024}),
]);
export const BODY_IDENTITY_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEA1R18ZXxQST1Y9vc6s864
JxQeTtht+uIULdyfp2n/YztMNYSzqDgPT18qdAjJ8QhTme8F1c4Sw20ma+e5/CcM
Fut372Jei3jdBEjbPXDRb8I+7tCjl0ca3KbvcN6Yk4+wwRUymqr3t+TT1GRwiurc
JtM+4kOqXIfmMSIAuCN8JcffPaYqYCLYgT48abaC4tHbRUGnFSbQi6IILI5XMIBQ
RFOiOq1oixD62Os5y7QMNH903Ky+HfLzh2b1HnIRShASXpnQU8UZHsp7JwmNyIsh
Rzsl3QL9hPt7jgfutzgh2Wjnje4BzXzDJ3KD/UqHpy3dOt2wS+lzMBpuSWhS7V+v
/yOqyorGQBhH1EBzJY8/2AYOYQbksJyWr7CsuUEmdGQfgJnF2r3lr60AluhWTw77
YWA6NxHi54V6uSOKkiUw743XsteHno61KjVrfsoiySSA74uxvhJ1LQh2T12CjGr6
3O0KrG0kbuYPB4O6bHyBLhQrlWXRrXtyxY7HKAomLw/FAgMBAAE=
-----END PUBLIC KEY-----
`;
export const BODY_IDENTITY_KEY_SHA256 = 'd6e08cfc6c8fca777e2f78511979f7f002891fbcc5a4021956c7b23e054ba620';
const ERRORS = new Set(['arguments', 'runtime_pin_mismatch', 'runtime_source_changed', 'module_scope', 'module_limit',
  'body_identity_invalid', 'body_identity_unavailable', 'query_binding_mismatch', 'saved_page_invalid', 'bundle_unavailable', 'configuration_unavailable', 'deadline', 'transport_unavailable', 'input_missing',
  'object_limit', 'encoding_invalid', 'body_invalid', 'index_binding', 'editorial_invalid',
  'directory_invalid', 'directory_input_required', 'plan_unresolved', 'compile_unavailable', 'sql_limit', 'sql_binding_mismatch', 'output_limit']);
class ReconstructionError extends Error { constructor(code, cause) { super(code, {cause}); this.code = code; } }
const need = (value, code) => { if (!value) throw new ReconstructionError(code); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hash = value => createHash('sha256').update(value).digest('hex');
const exec = promisify(execFile);
const safeCode = error => error instanceof ReconstructionError && ERRORS.has(error.code) ? error.code : 'compile_unavailable';
const checkTime = (deadline, now) => need(Number.isFinite(now()) && now() < deadline, 'deadline');
const parse = bytes => {
  try { return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); }
  catch { throw new ReconstructionError('body_invalid'); }
};
const cancel = body => { try { void body?.cancel().catch(() => {}); } catch {} };

const ENTRY = String.raw`
import {createHash} from 'node:crypto';
import {modelKey} from './apps/web/lib/encyclopedia/calculation-index.ts';
import {ajesText,ajesCatalogQuery,ajesQuery,ajesSourceCacheSql,AjesInputError} from './apps/web/lib/catalog/ajes-query.ts';
import {buildJapanPowerCandidatePlan,resolveJapanLocalSourceSelection,resolveJapanSourceSelection} from './apps/web/lib/catalog/japan-source-selection.ts';
import {japanLiteralSourceSelectionSql,JapanSourceSelectionTooLarge} from './apps/web/lib/catalog/japan-source-selection-sql.ts';
import {buildJapanBodyCandidatePlan} from './apps/web/lib/catalog/japan-body-selection.ts';
const hash=value=>createHash('sha256').update(value).digest('hex');
const record=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>record(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const timestamp=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)?Date.parse(value):NaN;
export function reconstruct(input){
 const query=ajesCatalogQuery({market:'japan',page:'1',pageSize:'24',city:'Новокузнецк',powerTo:'160',yearFrom:'2008',yearTo:'2027'});
 const names={...query};delete names.page;delete names.pageSize;delete names.sort;delete names.powerFrom;delete names.powerTo;
 names.sourceModelCandidates=true;
 const directorySql=ajesQuery({...names,aggregate:'models'},input.index).sql;
 const directory=input.directory, rows=directory?.models;
 const directorySqlSha256=hash(directorySql),directoryCacheHash=hash(JSON.stringify(['japan-completed-model-directory-v1',directorySql]));
 const report={directorySqlSha256,directoryCacheHash};
 if(!Number.isFinite(input.now)||Buffer.byteLength(JSON.stringify(directory))>256*1024
  ||!exact(directory,['version','kind','policy','queryHash','observedAt','models','pages'])||directory.kind!=='ajes-completed-model-directory-v1'||directory.version!==1
  ||directory.policy!=='japan-completed-model-directory-v1'||directory.queryHash!==directoryCacheHash
  ||!Array.isArray(rows)||!rows.length||!Array.isArray(directory.pages)||directory.pages.length!==Math.floor(rows.length/500)+1
  ||rows.some(row=>!exact(row,['make','model','total'])||typeof row.make!=='string'||!row.make.trim()||typeof row.model!=='string'||!row.model.trim()
   ||!Number.isSafeInteger(row.total)||row.total<0)
  ||new Set(rows.map(row=>JSON.stringify([row.make,row.model]))).size!==rows.length)return {...report,status:'directory_invalid'};
 let oldest=Infinity,observedAt='';
 for(let i=0;i<directory.pages.length;i++){
  const page=directory.pages[i],models=rows.slice(i*500,(i+1)*500),at=timestamp(page?.observedAt);
  if(!exact(page,['page','received','observedAt','modelsSha256','queryHash'])||page.page!==i+1||page.received!==models.length||page.received!==(i===directory.pages.length-1?rows.length%500:500)
   ||page.modelsSha256!==hash(JSON.stringify(models))||page.queryHash!==hash(directorySql.replace(/ limit 0,500$/,' limit '+i*500+',500'))
   ||!Number.isFinite(at)||at>input.now||input.now-at>=7*86400000)return {...report,status:'directory_invalid'};
  if(at<oldest){oldest=at;observedAt=page.observedAt;}
 }
 if(directory.observedAt!==observedAt)return {...report,status:'directory_invalid'};
 Object.assign(report,{directoryRows:rows.length,directoryPages:directory.pages.length,directoryObservedAt:observedAt,
  directoryAgeMs:input.now-oldest,directoryContentSha256:hash(JSON.stringify(directory))});
 const power=buildJapanPowerCandidatePlan({powerTo:query.powerTo,index:input.index,editorial:input.editorial});
 const keys=new Set(power.models.map(row=>row.modelKey));
 const admitted=value=>ajesText(ajesText(value));
 const relevant=rows.filter(row=>keys.has(modelKey(admitted(row.make),admitted(row.model)))||power.ownerStepwgn
  &&/^honda$/i.test(admitted(row.make))&&/^(?:step\s*w(?:a)?g(?:o)?n|степ\s*вагон|ステップワゴン)(?:$|[\s-])/i.test(admitted(row.model)));
 const unsupported=relevant.flatMap(row=>[row.make,row.model]).filter(value=>!/^[\p{L}\p{N} .+()&/_-]{1,80}$/u.test(value)||value.trim()!==value);
 report.relevantUnsupportedNames=unsupported.length;
 report.unsupportedNameClasses={bang:0,apostrophe:0,doubleQuote:0,semicolon:0,percent:0,backslash:0,over80:0,trim:0,other:0};
 for(const value of unsupported){
  let found=false;
  for(const [key,character] of [['bang','!'],['apostrophe',"'"],['doubleQuote','"'],['semicolon',';'],['percent','%'],['backslash','\\']])
   if(value.includes(character)){report.unsupportedNameClasses[key]++;found=true;}
  if(value.length>80){report.unsupportedNameClasses.over80++;found=true;}
  if(value.trim()!==value){report.unsupportedNameClasses.trim++;found=true;}
  if(!found)report.unsupportedNameClasses.other++;
 }
 const local=resolveJapanLocalSourceSelection({power});
 const plan=resolveJapanSourceSelection({power,sourceModels:rows,directoryComplete:true});
 Object.assign(report,{localSelectionPresent:!!local.selection,powerCohorts:power.models.length,
  powerEditorialIds:power.ids.length,powerPlanComplete:power.complete,selectionPresent:!!plan.selection,
  sourcePlanComplete:plan.complete,resolvedModels:plan.selection?.power?.models.length??0,
  ownerModels:plan.selection?.power?.ownerModels.length??0});
 const allowed=new Set(['power_index_invalid','power_facts_invalid','power_fact_invalid','power_model_identity_invalid',
  'power_editorial_invalid','power_editorial_identity_invalid','power_plan_incomplete','model_cohort_invalid',
  'source_model_identity_invalid','source_model_spelling_unsupported','owner_model_spelling_unsupported',
  'source_model_directory_incomplete','source_selection_empty']);
 report.unresolved=[...new Set(plan.unresolved)].map(value=>allowed.has(value)?value:'other').sort();
 if(!local.selection)return {...report,status:'local_plan_unresolved'};
 if(!plan.selection)return {...report,status:'resolved_plan_unresolved'};
 try{
  const predicate=japanLiteralSourceSelectionSql(plan.selection,'k',1000000);
  report.literalEncodedBytes=new URLSearchParams({sql:predicate}).toString().length-4;
  report.literalBudgetEncodedBytes=4010;
 }catch(error){report.literalError=error instanceof JapanSourceSelectionTooLarge?'too_large':error instanceof AjesInputError?'invalid_query':'invalid_descriptor';}
 try{
  const compiled=ajesQuery({...query,sourceSelection:plan.selection,sourceSelectionMode:'literal',sourcePhase:'k'},input.index);
  return {...report,status:compiled.sql.includes('(1=1)')?'unbounded_predicate':'compiled',sqlSha256:hash(compiled.sql),
   sqlBytes:Buffer.byteLength(compiled.sql),encodedBytes:new URLSearchParams({sql:compiled.sql}).toString().length,
   ...bodyReconstruction(input,query,power,rows,compiled.sql)};
 }catch(error){return {...report,status:error instanceof JapanSourceSelectionTooLarge?'literal_budget_exceeded':error instanceof AjesInputError?'compiled_query_invalid':'compiler_failed'};}
}

function bodyReconstruction(input,query,power,rows,powerSql){
 const plainSql=ajesQuery(query,input.index).sql;
 const binding=(role,sql)=>{const cacheSha256=hash(ajesSourceCacheSql(sql));return {role,querySha256:hash(sql),cacheSha256,
  slot:parseInt(cacheSha256.slice(0,8),16)%128};};
 const savedPageBindings=[binding('powerList',powerSql),binding('plainList',plainSql)];
 if(!input.sourceSchemas)return {savedPageBindings};
 const reasons=new Set(['body_source_schema_unobserved','body_encyclopedia_unavailable','body_evidence_unproven',
  'body_evidence_identity_invalid','body_plan_incomplete','model_cohort_invalid','source_model_identity_invalid',
  'source_model_spelling_unsupported','source_model_directory_incomplete','source_selection_empty']);
 const safeReasons=values=>[...new Set(values)].map(value=>reasons.has(value)?value:'other').sort();
 const describe=selection=>{
  try{const value=ajesQuery({...query,sourceSelection:selection,sourceSelectionMode:'literal',sourcePhase:'k'},input.index).sql;
   return {status:value.includes('(1=1)')?'unbounded_predicate':'compiled',sqlSha256:hash(value),sqlBytes:Buffer.byteLength(value),
    encodedBytes:new URLSearchParams({sql:value}).toString().length,bodyFieldPredicate:/\bbody_type\b/i.test(value)};
  }catch(error){return {status:error instanceof JapanSourceSelectionTooLarge?'literal_budget_exceeded'
   :error instanceof AjesInputError?'compiled_query_invalid':'compiler_failed'};}
 };
 const powerKeys=new Set(power.models.map(row=>JSON.stringify([row.modelKey,row.year])));
 const directoryKeys=new Set(rows.map(row=>modelKey(ajesText(ajesText(row.make)),ajesText(ajesText(row.model)))));
 const bodyPlans=[];
 for(const [schema,observedSourceFields] of [['unobserved',undefined],['plainList',input.sourceSchemas.plainList],['powerList',input.sourceSchemas.powerList]]){
  const body=buildJapanBodyCandidatePlan({selection:'suv',index:input.index,editorial:input.editorial,observedSourceFields});
  const local=resolveJapanLocalSourceSelection({power,body});
  const resolved=resolveJapanSourceSelection({power,body,sourceModels:rows,directoryComplete:true});
  const knownKeys=new Set(body.models.map(row=>row.modelKey));
  const report={schema,observedSchemaProvided:Array.isArray(observedSourceFields),bodySourceFieldObserved:!!body.sourceBody,
   sourceBodyLabelCount:body.sourceBody?.labels.length??0,bodyCohorts:body.models.length,bodyModelKeys:knownKeys.size,
   bodyEditorialIds:body.ids.length,bodyPlanComplete:body.complete,bodyUnresolved:safeReasons(body.unresolved),
   bodyPowerCohortIntersection:body.models.filter(row=>powerKeys.has(JSON.stringify([row.modelKey,row.year]))).length,
   directoryMatchedBodyModelKeys:[...knownKeys].filter(key=>directoryKeys.has(key)).length,
   directoryMatchedBodyRows:rows.filter(row=>knownKeys.has(modelKey(ajesText(ajesText(row.make)),ajesText(ajesText(row.model))))).length,
   localSelectionPresent:!!local.selection,resolvedSelectionPresent:!!resolved.selection,
   resolvedBodyModels:resolved.selection?.body?.models.length??0,
   resolvedBodyModelYears:(resolved.selection?.body?.models??[]).reduce((total,row)=>total+row.years.length,0),
   sourcePlanComplete:resolved.complete,unresolved:safeReasons(resolved.unresolved),productionDropsBody:!body.complete};
  if(resolved.selection){
   report.knownBodyCandidate=describe(resolved.selection);
   const active={...resolved.selection};if(!body.complete)delete active.body;
   report.activeCompiler=describe(active);
  }
  bodyPlans.push(report);
 }
 const evidence=buildJapanBodyCandidatePlan({selection:'suv',index:input.index,editorial:input.editorial});
 const bodyKeys=new Set(evidence.models.map(row=>JSON.stringify([row.modelKey,row.year])));
 const savedPageCandidateCounts=Object.entries(input.pageCandidates??{}).map(([role,items])=>({role,
  sampledItems:items.length,
  sourceBodyNonEmpty:items.filter(row=>typeof row.sourceBody==='string'&&row.sourceBody.trim()!=='').length,
  bodyEvidenceCohortMatches:items.filter(row=>bodyKeys.has(JSON.stringify([modelKey(ajesText(row.make),ajesText(row.model)),row.year]))).length,
  bodyAndPowerEvidenceCohortMatches:items.filter(row=>{
   const key=JSON.stringify([modelKey(ajesText(row.make),ajesText(row.model)),row.year]);return bodyKeys.has(key)&&powerKeys.has(key);
  }).length}));
 return {savedPageBindings,bodyPlans,savedPageCandidateCounts,admissionReplay:Array.isArray(input.admissionItems)
  ?replaySuv62Admission(input):{kind:'japan-suv62-admission-replay-v1',completed:false,
   status:'exact_24_item_power_page_unavailable',pricingNotPerformed:true,publicSafetyNotReplayed:true}};
}
import {ajesOffer as suv62Offer} from './apps/web/lib/catalog/ajes-offer.ts';
import {enrichJapanDrive as suv62Drive} from './apps/web/lib/catalog/japan-drive.ts';
import {applyEncyclopediaCalculation as suv62Annual,modelKey as suv62ModelKey,token as suv62Token,normalizeCalculationFactValue as suv62Normalize} from './apps/web/lib/encyclopedia/calculation-index.ts';
import {applyJapanFactoryFuel as suv62Fuel} from './apps/web/lib/encyclopedia/japan-fuel-reference.ts';
import {applyCatalogEditorial as suv62Editorial,editorialHidden as suv62Hidden} from './apps/web/lib/catalog/editorial.ts';
import {applyJapanOwnerSpecifications as suv62Owner} from './apps/web/lib/catalog/japan-owner-specifications.ts';
import {catalogInventoryAgeDecision as suv62Age,catalogVehicleExcluded as suv62Excluded} from './apps/web/lib/catalog/inventory-admission.ts';
import {catalogBodyType as suv62Body} from './apps/web/lib/catalog/pickup-body.ts';
import {japanSourceBody as suv62SourceBody} from './apps/web/lib/catalog/japan-source-body.ts';
import {japanLocalPowerHp as suv62LocalPower,japanSupplierPower as suv62SupplierPower,japanUnknownPower as suv62UnknownPower} from './apps/web/lib/catalog/japan-source-power.ts';
import {japanChassisCode as suv62Chassis} from './apps/web/lib/encyclopedia/japan-chassis-drive.ts';

const suv62Bodies=['suv','offroad','sedan','hatchback','wagon','minivan','coupe','convertible','pickup','van','unknown','other'];
const suv62Fields=['fuel','powertrainKind','engineCc','powerHp','powerKw','icePowerKw','power30MinKw','transmission','drive','bodyType','engineCode','grossVehicleWeightKg','generation','chassisCode','other'];
const suv62Exists=value=>value!==undefined&&value!==null&&value!==''&&value!==0&&suv62Token(value)!=='unknown';
const suv62Same=(field,a,b)=>['powerHp','powerKw','icePowerKw'].includes(field)
  ?Math.abs(Number(a)-Number(b))<=(field==='powerHp'?1:0.74):suv62Normalize(field,a)===suv62Normalize(field,b);
const suv62BodyLabel=offer=>{const value=suv62Body(offer);return !value?'unknown':suv62Bodies.includes(value)?value:'other';};
const suv62Count=(rows,predicate)=>rows.reduce((sum,row,index)=>sum+Number(Boolean(predicate(row,index))),0);
function suv62Summary(rows){
 const bodyTypes=Object.fromEntries(suv62Bodies.map(key=>[key,0]));
 for(const row of rows)bodyTypes[suv62BodyLabel(row)]++;
 return {rows:rows.length,bodyTypes,localPowerKnown:suv62Count(rows,row=>suv62LocalPower(row)!==undefined),
  supplierPowerKnown:suv62Count(rows,row=>!!suv62SupplierPower(row)),powerUnknown:suv62Count(rows,suv62UnknownPower)};
}

// These predicates mirror e4a435f's annual matcher for diagnosis only. Results
// come from the real exported matcher; this trace never supplies admission.
function suv62Trace(offer,index){
 const identity={...offer,chassisCode:offer.chassisCode||offer.operational?.chassisCode};
 const annual=(index.models[suv62ModelKey(offer.make,offer.model)]||[]).filter(fact=>fact.year===offer.year);
 const rounded=(fact,field,value)=>field==='engineCc'&&offer.market==='japan'
  &&suv62Exists(identity.chassisCode)&&suv62Same('chassisCode',identity.chassisCode,fact.constraints.chassisCode)
  &&Number(identity.engineCc)%100===0&&Math.abs(Number(identity.engineCc)-Number(value))<=25;
 const failures=fact=>Object.entries(fact.constraints).filter(([field,value])=>suv62Exists(identity[field])
  &&!suv62Same(field,identity[field],value)&&!rounded(fact,field,value)).map(([field])=>suv62Fields.includes(field)?field:'other');
 const nonConflicting=fact=>failures(fact).length===0;
 const missingCode=fact=>['generation','chassisCode','engineCode'].filter(field=>suv62Exists(identity[field])
  &&(!suv62Exists(fact.constraints[field])||!suv62Same(field,identity[field],fact.constraints[field])));
 const compatible=fact=>nonConflicting(fact)&&missingCode(fact).length===0;
 const exact=annual.filter(fact=>fact.trims.includes(suv62Token(offer.trim)));
 const specific=Boolean((/\d/u.test(suv62Token(offer.trim))&&/[\p{L}]/u.test(suv62Token(offer.trim)))||identity.engineCode||identity.chassisCode);
 let candidates=specific?exact.filter(compatible):[],method=candidates.length?'exact_trim':null;
 const technical=annual.filter(fact=>compatible(fact)&&['chassisCode','engineCode'].some(field=>suv62Exists(identity[field])
  &&suv62Exists(fact.constraints[field])&&suv62Same(field,identity[field],fact.constraints[field])));
 if(!candidates.length&&(suv62Exists(identity.chassisCode)||suv62Exists(identity.engineCode))&&technical.length){candidates=technical;method='technical_identity';}
 const power=value=>Number(value.powerKw)||(Number(value.powerHp)*0.73549875);
 const pool=annual.filter(nonConflicting);
 const strong=fact=>{
  const values=fact.values;
  if(!suv62Exists(identity.fuel)||!suv62Exists(values.fuel)||!suv62Same('fuel',identity.fuel,values.fuel))return false;
  if(suv62Exists(identity.powertrainKind)&&(!suv62Exists(values.powertrainKind)||!suv62Same('powertrainKind',identity.powertrainKind,values.powertrainKind)))return false;
  const ice=Number(identity.icePowerKw)>0,a=ice?Number(identity.icePowerKw):power(identity),b=ice?Number(values.icePowerKw):power(values);
  if(!(a>0&&b>0&&Math.abs(a-b)<=0.75))return false;
  const anchor=field=>suv62Exists(identity[field])&&suv62Exists(values[field])&&suv62Same(field,identity[field],values[field]);
  return suv62Normalize('fuel',identity.fuel)==='electric'?anchor('drive')&&anchor('bodyType'):anchor('engineCc')&&(anchor('drive')||anchor('bodyType'));
 };
 const ordinary=fact=>{
  if(!['petrol','diesel'].includes(suv62Normalize('fuel',identity.fuel)))return false;
  const values=fact.values;
  if(!suv62Exists(values.fuel)||!suv62Same('fuel',identity.fuel,values.fuel))return false;
  if(suv62Exists(identity.powertrainKind)&&(!suv62Exists(values.powertrainKind)||!suv62Same('powertrainKind',identity.powertrainKind,values.powertrainKind)))return false;
  const a=Number(identity.icePowerKw)||power(identity),b=Number(identity.icePowerKw)>0?Number(values.icePowerKw):power(values);
  const powerAnchor=a>0&&b>0&&Math.abs(a-b)<=0.75;
  const volumeAnchor=suv62Exists(identity.engineCc)&&suv62Exists(values.engineCc)&&suv62Same('engineCc',identity.engineCc,values.engineCc);
  const layoutAnchor=['drive','bodyType'].some(field=>suv62Exists(identity[field])&&suv62Exists(values[field])&&suv62Same(field,identity[field],values[field]));
  const exactOutput=Number(identity.powerHp)>0&&Number(values.powerHp)>0?Math.abs(Number(identity.powerHp)-Number(values.powerHp))<0.01:Math.abs(a-b)<0.1;
  const factoryGearbox=exactOutput&&suv62Exists(identity.transmission)&&suv62Exists(fact.constraints.transmission)&&suv62Same('transmission',identity.transmission,fact.constraints.transmission)
   &&fact.sources.engineCc?.kind==='manufacturer'&&Boolean(fact.sources.engineCc.batchId)
   &&['powerHp','powerKw','icePowerKw'].some(field=>fact.sources[field]?.kind==='manufacturer'&&Boolean(fact.sources[field].batchId));
  return (powerAnchor&&(volumeAnchor||factoryGearbox))||((powerAnchor||volumeAnchor)&&layoutAnchor);
 };
 const strongCount=suv62Count(pool,strong),ordinaryCount=suv62Count(pool,ordinary);
 if(!candidates.length&&(strongCount||ordinaryCount)){candidates=pool;method='specification_consensus';}
 const suvFacts=annual.filter(fact=>suv62SourceBody(fact.values.bodyType)==='suv'&&fact.sources.bodyType);
 const conflictFields=new Set(suvFacts.flatMap(failures)),missingCodes=new Set(suvFacts.flatMap(missingCode));
 const bodyEntries=candidates.filter(fact=>suv62Exists(fact.values.bodyType));
 const bodyUnanimous=bodyEntries.length===candidates.length&&bodyEntries.length>0
  &&bodyEntries.every(fact=>suv62Same('bodyType',fact.values.bodyType,bodyEntries[0].values.bodyType));
 return {annualFacts:annual.length,suvFacts:suvFacts.length,suvNonConflicting:suv62Count(suvFacts,nonConflicting),
  suvCompatible:suv62Count(suvFacts,compatible),exact:exact.length,exactCompatible:suv62Count(exact,compatible),
  technical:technical.length,pool:pool.length,strong:strongCount,ordinary:ordinaryCount,candidates:candidates.length,method,
  bodyEntries:bodyEntries.length,bodyUnanimous,conflictFields:[...conflictFields],missingCodes:[...missingCodes],
  sourcePresence:{fuel:suv62Exists(identity.fuel),drive:suv62Exists(identity.drive),transmission:suv62Exists(identity.transmission),
   engineCc:suv62Exists(identity.engineCc),chassis:suv62Exists(identity.chassisCode),localPower:suv62Exists(identity.powerHp)||suv62Exists(identity.powerKw)||suv62Exists(identity.icePowerKw)},
  prefixOnlyCompatible:suv62Count(suvFacts,fact=>suv62Exists(identity.chassisCode)&&suv62Exists(fact.constraints.chassisCode)
   &&!suv62Same('chassisCode',identity.chassisCode,fact.constraints.chassisCode)
   &&suv62Chassis(identity.chassisCode)===suv62Chassis(fact.constraints.chassisCode))};
}

// Anonymous model/year groups. Every annual fact stays in the denominator,
// including mechanically incompatible, undocumented and missing-body variants.
function suv62AnnualBodyDiagnostics(offers,index){
 const fields=suv62Fields.filter(field=>field!=='other');
 const pairStates=()=>({bothMissing:0,sourceMissing:0,donorMissing:0,equal:0,conflict:0});
 const constraintPairs=()=>Object.fromEntries(fields.map(field=>[field,pairStates()]));
 const deltas=()=>({zero:0,upTo25:0,above25UpTo50:0,above50:0,bothMissing:0,sourceMissing:0,donorMissing:0,invalid:0});
 const constraints={allAnnualFacts:constraintPairs(),suvFacts:constraintPairs()};
 const groups=new Map();
 for(const offer of offers){
  const key=suv62ModelKey(offer.make,offer.model),id=JSON.stringify([key,offer.year]);
  if(!groups.has(id))groups.set(id,{offers:[],facts:(index.models[key]||[]).filter(fact=>fact.year===offer.year)});
  groups.get(id).offers.push(offer);
 }
 const cohorts=[];
 for(const group of groups.values()){
  const bodyTypes=Object.fromEntries(suv62Bodies.map(body=>[body,0]));
  const bodySourceKinds={manufacturer:0,official_registry:0,manual:0,owner_reference:0,missing:0,other:0};
  let missingBodyFacts=0,unrecognizedBodyFacts=0;
  for(const fact of group.facts){
   const raw=fact.values.bodyType,body=suv62SourceBody(raw),source=fact.sources.bodyType;
   if(!suv62Exists(raw))missingBodyFacts++;else if(!body)unrecognizedBodyFacts++;
   bodyTypes[body&&suv62Bodies.includes(body)?body:suv62Exists(raw)?'other':'unknown']++;
   bodySourceKinds[!source?'missing':Object.hasOwn(bodySourceKinds,source.kind)&&!['missing','other'].includes(source.kind)?source.kind:'other']++;
  }
  const known=Object.entries(bodyTypes).filter(([body,count])=>!['unknown','other'].includes(body)&&count>0);
  const allBodyDocumentedAndUnanimous=group.facts.length>0&&missingBodyFacts===0&&unrecognizedBodyFacts===0
   &&bodySourceKinds.missing===0&&bodySourceKinds.other===0&&known.length===1;
  const suvFacts=group.facts.filter(fact=>suv62SourceBody(fact.values.bodyType)==='suv'&&fact.sources.bodyType);
  const engineCcDeltas={allAnnualFacts:deltas(),suvFacts:deltas()};
  for(const [scope,facts] of [['allAnnualFacts',group.facts],['suvFacts',suvFacts]])for(const offer of group.offers){
   const identity={...offer,chassisCode:offer.chassisCode||offer.operational?.chassisCode};
   for(const fact of facts){
    for(const field of fields){
     const left=identity[field],right=fact.constraints[field],a=suv62Exists(left),b=suv62Exists(right);
     constraints[scope][field][!a&&!b?'bothMissing':!a?'sourceMissing':!b?'donorMissing':suv62Same(field,left,right)?'equal':'conflict']++;
    }
    const left=identity.engineCc,right=fact.constraints.engineCc,a=suv62Exists(left),b=suv62Exists(right);
    const delta=Math.abs(Number(left)-Number(right));
    const bucket=!a&&!b?'bothMissing':!a?'sourceMissing':!b?'donorMissing'
     :!Number.isFinite(delta)||!(Number(left)>0&&Number(right)>0)?'invalid'
     :delta===0?'zero':delta<=25?'upTo25':delta<=50?'above25UpTo50':'above50';
    engineCcDeltas[scope][bucket]++;
   }
  }
  cohorts.push({sourceRows:group.offers.length,annualFacts:group.facts.length,suvFacts:suvFacts.length,
   bodyTypes,missingBodyFacts,unrecognizedBodyFacts,bodySourceKinds,allBodyDocumentedAndUnanimous,
   allBodySuv:allBodyDocumentedAndUnanimous&&bodyTypes.suv===group.facts.length,
   allBodyMissing:missingBodyFacts===group.facts.length,bodyDivergent:known.length>1,engineCcDeltas});
 }
 cohorts.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 const sum=predicate=>cohorts.reduce((total,cohort)=>total+(predicate(cohort)?cohort.sourceRows:0),0);
 return {scope:'saved_rows_with_at_least_one_documented_suv_annual_fact',sourceRows:offers.length,cohortCount:cohorts.length,
  constraintCountUnit:'source_row_times_donor_fact',engineCcDeltaBasis:'absolute_source_minus_donor_constraint',
  constraintComparison:'normalized_equality_without_rounded_volume_exception',
  rowsWithAllAnnualBodyDocumentedAndUnanimous:sum(row=>row.allBodyDocumentedAndUnanimous),
  rowsWithAllAnnualBodySuv:sum(row=>row.allBodySuv),rowsWithAllAnnualBodyMissing:sum(row=>row.allBodyMissing),
  rowsWithAllAnnualBodyDivergent:sum(row=>row.bodyDivergent),rowsWithAnyAnnualBodyMissing:sum(row=>row.missingBodyFacts>0),
  rowsWithAnyAnnualBodyUnrecognized:sum(row=>row.unrecognizedBodyFacts>0),
  rowsWithAnyAnnualBodySourceMissing:sum(row=>row.bodySourceKinds.missing>0),
  rowsWithAnyAnnualBodySourceUnrecognized:sum(row=>row.bodySourceKinds.other>0),constraints,cohorts};
}

/** Fixed 24-lot replay only. No row, ID, model, trim, code, source value,
 * price, URL or private provenance is returned. Neutral rates satisfy the pure
 * constructor's shape and are not market/price evidence. */
export function replaySuv62Admission(input){
 if(!Number.isFinite(input.now)||!input.index||!input.editorial||!Array.isArray(input.admissionItems)||input.admissionItems.length!==24)throw Error('admission_replay_input');
 const observedAt='2026-11-29T16:53:29.144Z',clock=new Date(Number.isFinite(input.admissionNow)?input.admissionNow:input.now);
 const stageNames=['source','drive','annual','factoryFuel','editorial','owner','admitted'];
 const stages=Object.fromEntries(stageNames.map(name=>[name,[]]));
 const traces=[],bodyInputs=[],counterfactuals={canonicalChassis:[],factoryFuelBeforeAnnual:[],sourcePwIdentityAnchor:[],combinedAnchors:[]};
 const eligible={canonicalChassis:0,factoryFuelBeforeAnnual:0,sourcePwIdentityAnchor:0,combinedAnchors:0};
 let editorialHidden=0,inventoryExcluded=0,vehicleExcluded=0;
 const rate=lot=>({currency:'JPY',cbrRate:1,nominal:1,effectiveRate:1,rateDate:observedAt,rateSource:'cbr',sourcePrice:lot.finalPriceJpy,sourcePriceRub:lot.finalPriceJpy});
 for(const lot of input.admissionItems){
  const source=suv62Offer(lot,rate(lot),observedAt);stages.source.push(source);
  const drive=suv62Drive(source,input.index);stages.drive.push(drive);
  const trace=suv62Trace(drive,input.index);traces.push(trace);if(trace.suvFacts>0)bodyInputs.push(drive);
  const annual=suv62Annual(drive,input.index);stages.annual.push(annual);
  const fueled=suv62Fuel(annual);stages.factoryFuel.push(fueled);
  if(suv62Hidden(fueled,input.editorial))editorialHidden++;
  else{
   const editorial=suv62Editorial(fueled,input.editorial);stages.editorial.push(editorial);
   const owned=suv62Owner(editorial);stages.owner.push(owned);
   const age=suv62Age(owned,clock),excluded=suv62Excluded(owned);
   if(!age.eligible)inventoryExcluded++;if(excluded)vehicleExcluded++;
   if(age.eligible&&!excluded)stages.admitted.push(owned);
  }
  // Three isolated counterfactuals and one explicitly requested combined
  // diagnostic. All operate on immutable copies, never on production input.
  const key=suv62ModelKey(drive.make,drive.model),code=drive.chassisCode||drive.operational?.chassisCode;
  const canonicalCode=suv62Chassis(code),facts=input.index.models[key]||[];
  const changed=suv62Exists(code)&&canonicalCode!==code||facts.some(fact=>fact.year===drive.year&&suv62Exists(fact.constraints.chassisCode)&&suv62Chassis(fact.constraints.chassisCode)!==fact.constraints.chassisCode);
  if(changed)eligible.canonicalChassis++;
  const canonicalOffer=changed?{...drive,...(drive.chassisCode?{chassisCode:canonicalCode}:{}),operational:{...drive.operational,chassisCode:canonicalCode}}:drive;
  let canonicalIndex=input.index;
  if(changed){
   const canonicalFacts=facts.map(fact=>({...fact,constraints:{...fact.constraints,
    ...(suv62Exists(fact.constraints.chassisCode)?{chassisCode:suv62Chassis(fact.constraints.chassisCode)}:{})}}));
   // Preserve every other exact lookup/enumeration, including ASTRA siblings,
   // without copying or walking the large index merely to replace one key.
   canonicalIndex={...input.index,models:new Proxy(input.index.models,{get:(target,property,receiver)=>property===key?canonicalFacts:Reflect.get(target,property,receiver)})};
   counterfactuals.canonicalChassis.push(suv62Annual(canonicalOffer,canonicalIndex));
  }else counterfactuals.canonicalChassis.push(annual);
  const earlyFuel=suv62Fuel(drive);if(earlyFuel!==drive)eligible.factoryFuelBeforeAnnual++;
  counterfactuals.factoryFuelBeforeAnnual.push(suv62Annual(earlyFuel,input.index));
  const supplier=suv62SupplierPower(drive),canAnchor=supplier?.combustionPreviewEligible===true;
  if(canAnchor)eligible.sourcePwIdentityAnchor++;
  // This is deliberately only a hypothetical identity input. Only body counts
  // are projected, so injected hp cannot masquerade as verified/local power.
  counterfactuals.sourcePwIdentityAnchor.push(canAnchor?suv62Annual({...drive,powerHp:supplier.hp},input.index):annual);
  const combinedFuel=suv62Fuel(canonicalOffer),combinedPower=suv62SupplierPower(combinedFuel);
  const combinedCanAnchor=combinedPower?.combustionPreviewEligible===true;
  if(changed||combinedFuel!==canonicalOffer||combinedCanAnchor)eligible.combinedAnchors++;
  counterfactuals.combinedAnchors.push(suv62Annual(combinedCanAnchor?{...combinedFuel,powerHp:combinedPower.hp}:combinedFuel,canonicalIndex));
 }
 const bodyRows=traces.filter(trace=>trace.suvFacts>0);
 const count=predicate=>suv62Count(bodyRows,predicate);
 const failedConstraintFields=Object.fromEntries(suv62Fields.map(field=>[field,count(trace=>trace.conflictFields.includes(field))]));
 const missingOrConflictingCodes=Object.fromEntries(['generation','chassisCode','engineCode'].map(field=>[field,count(trace=>trace.missingCodes.includes(field))]));
 const annualMatchDiagnostics={rowsWithAnnualFacts:suv62Count(traces,trace=>trace.annualFacts>0),rowsWithSuvFacts:bodyRows.length,
  suvFactCount:bodyRows.reduce((sum,trace)=>sum+trace.suvFacts,0),rowsWithSuvNonConflicting:count(trace=>trace.suvNonConflicting>0),
  rowsWithSuvCompatible:count(trace=>trace.suvCompatible>0),rowsWithAnyExactTrim:count(trace=>trace.exact>0),
  rowsWithCompatibleExactTrim:count(trace=>trace.exactCompatible>0),rowsWithTechnicalIdentity:count(trace=>trace.technical>0),
  rowsWithNonConflictingPool:count(trace=>trace.pool>0),rowsWithStrongAnchor:count(trace=>trace.strong>0),
  rowsWithOrdinaryAnchor:count(trace=>trace.ordinary>0),rowsWithCandidatePool:count(trace=>trace.candidates>0),
  rowsMissingBodyInPool:count(trace=>trace.candidates>trace.bodyEntries),rowsWithNonUnanimousBody:count(trace=>trace.bodyEntries>0&&!trace.bodyUnanimous),
  rowsWithUnanimousBody:count(trace=>trace.bodyUnanimous),rowsWithPrefixOnlyCodeDifference:count(trace=>trace.prefixOnlyCompatible>0),
  failedConstraintFields,missingOrConflictingCodes,
  sourcePresence:Object.fromEntries(['fuel','drive','transmission','engineCc','chassis','localPower'].map(field=>[field,count(trace=>trace.sourcePresence[field])])),
  diagnosticPredicates:'mirrored_exact_e4a_annual_matcher_not_admission_authority'};
 const bodyOnly=rows=>{const summary=suv62Summary(rows);return {rows:summary.rows,bodyTypes:summary.bodyTypes};};
 const baseline=stages.annual;
 return {kind:'japan-suv62-admission-replay-v1',completed:true,status:'replayed',pricingNotPerformed:true,publicSafetyNotReplayed:true,
  admissionBoundary:'before_public_safety_and_pricing',sourcePhase:'k',
  ratePurpose:'synthetic_unit_rate_for_classification_only',actualCurrencyRateReplayed:false,rows:24,
  sourceObservedAt:observedAt,replayClock:new Date(clock).toISOString(),counterfactualComparisonStage:'annual',
  stages:Object.fromEntries(stageNames.map(name=>[name,suv62Summary(stages[name])])),
  exclusions:{editorialHidden,inventoryExcluded,vehicleExcluded},annualMatchDiagnostics,
  annualBodyCohorts:suv62AnnualBodyDiagnostics(bodyInputs,input.index),
  counterfactuals:Object.fromEntries(Object.entries(counterfactuals).map(([name,rows])=>[name,{diagnosticOnly:true,eligibleRows:eligible[name],
   ...bodyOnly(rows),newSuvRows:suv62Count(rows,(row,index)=>suv62BodyLabel(row)==='suv'&&suv62BodyLabel(baseline[index])!=='suv')}]))};
}

`;
const ioStub = 'const denied=()=>{throw Error("readonly_io_denied")}; export const getDataRoot=denied,readDataJson=denied,mutateDataJson=denied; export default new Proxy({}, {get:()=>denied});';
// Editorial helpers construct this context at module load, but the replay always
// passes the saved editorial snapshot explicitly. Ambient context is forbidden.
const asyncContextStub = 'const denied=()=>{throw Error("readonly_io_denied")}; export class AsyncLocalStorage {getStore(){return denied()} run(){return denied()} enterWith(){return denied()} disable(){return denied()}}';

/** Pure compiler seam: readSource returns immutable source text, never code from
 * JSON inputs. Relative imports stay within the pinned web-lib namespace. */
export async function bundleSuv62Compiler({readSource, files, deadline = Date.now() + LIMIT.totalMs, now = Date.now}) {
  need(typeof readSource === 'function' && files instanceof Set, 'module_scope');
  let modules = 0, bytes = 0;
  const cache = new Map();
  try {
    const compiled = await build({stdin: {contents: ENTRY, sourcefile: 'suv62-entry.ts', loader: 'ts'},
      bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', treeShaking: true, tsconfigRaw: {},
      plugins: [{name: 'pinned-readonly-modules', setup(b) {
        b.onResolve({filter: /.*/}, args => {
          checkTime(deadline, now);
          if (args.path === 'node:crypto') return {path: args.path, external: true};
          if (['node:fs', 'node:path', 'node:async_hooks', 'server-only'].includes(args.path)) return {path: args.path, namespace: 'denied-io'};
          need(args.path.startsWith('./') || args.path.startsWith('../'), 'module_scope');
          const base = args.importer ? path.posix.dirname(args.importer) : '.';
          const relative = path.posix.normalize(path.posix.join(base, args.path));
          need(relative.startsWith('apps/web/lib/') && !relative.includes('\\'), 'module_scope');
          const found = [relative, ...['.ts','.tsx','.mjs','.js','/index.ts','/index.mjs','/index.js'].map(suffix => relative + suffix)]
            .find(candidate => files.has(candidate));
          need(found, 'module_scope');
          if (found === 'apps/web/lib/data.ts') return {path: found, namespace: 'denied-io'};
          return {path: found, namespace: 'pinned-source'};
        });
        b.onLoad({filter: /.*/, namespace: 'denied-io'}, args => ({contents: args.path === 'server-only' ? ''
          : args.path === 'node:async_hooks' ? asyncContextStub : ioStub, loader: 'js'}));
        b.onLoad({filter: /.*/, namespace: 'pinned-source'}, async args => {
          checkTime(deadline, now);
          if (!cache.has(args.path)) {
            need(++modules <= LIMIT.modules, 'module_limit');
            const source = await readSource(args.path);
            need(typeof source === 'string' && Buffer.byteLength(source) <= LIMIT.moduleBytes, 'module_limit');
            bytes += Buffer.byteLength(source); need(bytes <= LIMIT.sourceBytes, 'module_limit'); cache.set(args.path, source);
          }
          return {contents: cache.get(args.path), loader: args.path.endsWith('.json') ? 'json'
            : args.path.endsWith('.tsx') ? 'tsx' : args.path.endsWith('.ts') ? 'ts' : 'js'};
        });
      }}]});
    checkTime(deadline, now);
    const source = compiled.outputFiles?.[0]?.text;
    need(typeof source === 'string' && Buffer.byteLength(source) <= LIMIT.bundleBytes, 'module_limit');
    // No process, network, filesystem, timers or dynamic import capability is
    // available to the pinned application helpers, including during execution.
    const module = {exports: {}};
    const context = vm.createContext({module, exports: module.exports, Buffer, URLSearchParams, TextDecoder, TextEncoder, suv62Now: now(),
      require: name => { need(name === 'node:crypto', 'module_scope'); return crypto; }},
    {codeGeneration: {strings: false, wasm: false}});
    // Pure helpers see one pinned clock. The inventory/public-safety replay uses
    // the exact saved page observation, independent of the diagnostic run date.
    new vm.Script('{const NativeDate=Date;globalThis.Date=class Date extends NativeDate {constructor(...args){super(...(args.length?args:[globalThis.suv62Now]))} static now(){return globalThis.suv62Now}}}')
      .runInContext(context, {timeout: LIMIT.compileMs});
    new vm.Script(source, {filename: 'pinned-suv62-compiler'}).runInContext(context, {timeout: LIMIT.compileMs});
    need(typeof module.exports.reconstruct === 'function', 'bundle_unavailable');
    return {compile(input) {
      checkTime(deadline, now); need(Number.isSafeInteger(input?.now), 'compile_unavailable'); context.suv62Input = input;
      context.suv62Now = Number.isSafeInteger(input.admissionNow) ? input.admissionNow : input.now;
      try {
        return new vm.Script('module.exports.reconstruct(suv62Input)').runInContext(context,
          {timeout: Math.max(1, Math.min(LIMIT.compileMs, deadline - now()))});
      } catch (error) { throw new ReconstructionError('compile_unavailable', error); }
      finally { delete context.suv62Input; }
    }};
  } catch (error) {
    if (error instanceof ReconstructionError) throw error;
    throw new ReconstructionError('bundle_unavailable', error);
  }
}

/** Actual source authority comes from git objects at the fixed commit. Neither
 * working-tree files, node_modules, tsconfig nor user-provided modules are loaded. */
export async function prepareSuv62Runtime(runtimeRoot, {deadline = Date.now() + LIMIT.totalMs, now = Date.now} = {}) {
  need(typeof runtimeRoot === 'string' && path.isAbsolute(runtimeRoot), 'arguments');
  const git = async args => {
    checkTime(deadline, now);
    try { return (await exec('git', ['-c', 'core.fsmonitor=false', '-C', runtimeRoot, ...args], {encoding: 'utf8',
      timeout: Math.max(1, Math.min(5000, deadline - now())), maxBuffer: LIMIT.moduleBytes,
      env: {PATH: process.env.PATH, LANG: 'C.UTF-8', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_OPTIONAL_LOCKS: '0', GIT_NO_REPLACE_OBJECTS: '1'}})).stdout; }
    catch { throw new ReconstructionError('runtime_pin_mismatch'); }
  };
  const verify = async () => {
    const identity = (await git(['rev-parse', 'HEAD', 'HEAD^{tree}'])).trim().split('\n');
    need(identity[0] === PROFILE.runtimeSha && identity[1] === PROFILE.runtimeTree, 'runtime_pin_mismatch');
    need((await git(['status', '--porcelain', '--untracked-files=no'])).trim() === '', 'runtime_source_changed');
  };
  await verify();
  const files = new Set((await git(['ls-tree', '-r', '--name-only', PROFILE.runtimeSha, '--', 'apps/web/lib'])).trim().split('\n'));
  const compiler = await bundleSuv62Compiler({files, deadline, now,
    readSource: file => git(['show', `${PROFILE.runtimeSha}:${file}`])});
  await verify();
  return compiler;
}

export function validateSuv62Inputs(inputs, profile = PROFILE) {
  const {binding, index, editorial, directory} = inputs;
  const key = `knowledge/encyclopedia/calculation-indexes/${profile.indexDigest}.json`;
  need(object(binding) && binding.version === 1 && binding.release === profile.bindingReleaseSha
    && binding.digest === profile.indexDigest && binding.key === key, 'index_binding');
  need(object(index) && index.version === 1 && object(index.models) && index.digest === profile.indexDigest
    && hash(JSON.stringify(index.models)) === profile.indexDigest, 'index_binding');
  need(object(editorial) && typeof editorial.revision === 'string' && object(editorial.entries), 'editorial_invalid');
  need(object(directory), 'directory_invalid');
  return {index, editorial, directory};
}

const encode = value => encodeURIComponent(value).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const hmac = (key, value) => createHmac('sha256', key).update(value).digest();
/** Four fixed inputs, then two compiler-bound saved LIST slots. No URL/key, retries,
 * redirects, HEAD/listing, writes, provider or host transport is exposed. */
export function createSuv62Reader({environment, fetcher = globalThis.fetch, now = Date.now, deadline, counters}) {
  const access = environment?.REGCLOUD_S3_ACCESS_KEY_ID, secret = environment?.REGCLOUD_S3_SECRET_ACCESS_KEY;
  need(typeof access === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(access)
    && typeof secret === 'string' && secret.length >= 16 && secret.length <= 256, 'configuration_unavailable');
  let position = 0, pageBindings;
  const read = async role => {
    const definition = OBJECTS[position];
    const saved = definition?.querySha256 ? pageBindings?.find(row => row.role === role) : null;
    const object = definition?.querySha256 ? {...definition, key: saved?.key} : definition;
    need(object && role === object.role && typeof object.key === 'string', 'object_limit'); position++;
    checkTime(deadline, now);
    const controller = new AbortController(), duration = Math.max(1, Math.min(LIMIT.requestMs, deadline - now()));
    const timer = setTimeout(() => controller.abort(), duration);
    let response, reader, received = 0, pulls = 0, onAbort;
    const interrupted = new Promise((_, reject) => {
      onAbort = () => reject(new ReconstructionError('deadline')); controller.signal.addEventListener('abort', onAbort, {once: true});
    });
    interrupted.catch(() => {});
    const live = () => { checkTime(deadline, now); need(!controller.signal.aborted, 'deadline'); };
    try {
      const url = new URL('https://s3.regru.cloud/avtocena-staging-8120751/'
        + ('migration-staging/full-20261011/' + object.key).split('/').map(encode).join('/'));
      const stamp = new Date(now()).toISOString().replace(/[:-]|\.\d{3}/g, ''), day = stamp.slice(0, 8);
      const scope = `${day}/us-east-1/s3/aws4_request`, payload = hash('');
      const headers = {host: url.host, 'x-amz-content-sha256': payload, 'x-amz-date': stamp};
      const names = Object.keys(headers).sort(), canonicalHeaders = names.map(name => `${name}:${headers[name]}\n`).join('');
      const canonical = ['GET', url.pathname, '', canonicalHeaders, names.join(';'), payload].join('\n');
      const signing = hmac(hmac(hmac(hmac('AWS4' + secret, day), 'us-east-1'), 's3'), 'aws4_request');
      const signature = createHmac('sha256', signing).update(['AWS4-HMAC-SHA256', stamp, scope, hash(canonical)].join('\n')).digest('hex');
      headers.authorization = `AWS4-HMAC-SHA256 Credential=${access}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`;
      headers['accept-encoding'] = 'identity';
      live(); counters.objectGets++;
      response = await Promise.race([Promise.resolve(fetcher(url, {method: 'GET', headers, redirect: 'error', signal: controller.signal}))
        .then(value => { if (controller.signal.aborted) { cancel(value.body); throw new ReconstructionError('deadline'); } return value; }), interrupted]);
      live();
      if (response.status === 404 && definition.querySha256) return null;
      need(response.status !== 404, 'input_missing'); need(response.status === 200, 'transport_unavailable');
      const encoding = response.headers.get('content-encoding') || 'identity';
      need(['identity', 'gzip'].includes(encoding), 'encoding_invalid');
      const declared = response.headers.get('content-length');
      need(declared === null || /^\d{1,10}$/.test(declared) && Number(declared) > 0 && Number(declared) <= object.maxBytes, 'object_limit');
      reader = response.body?.getReader(); need(reader, 'body_invalid'); const chunks = [];
      while (true) {
        live(); need(++pulls <= LIMIT.bodyReads, 'object_limit');
        const item = await Promise.race([reader.read(), interrupted]); live(); if (item.done) break;
        need(item.value instanceof Uint8Array && received + item.value.byteLength <= object.maxBytes, 'object_limit');
        received += item.value.byteLength; chunks.push(item.value);
      }
      let body = Buffer.concat(chunks, received);
      // Node fetch may already decode Content-Encoding:gzip. Bound both the
      // streamed result and a still-compressed body's decoded size.
      if (encoding === 'gzip' && body[0] === 0x1f && body[1] === 0x8b) {
        need(declared === null || received === Number(declared), 'body_invalid');
        try { body = gunzipSync(body, {maxOutputLength: object.maxBytes}); }
        catch { throw new ReconstructionError('body_invalid'); }
      } else if (encoding === 'identity') need(declared === null || received === Number(declared), 'body_invalid');
      live(); need(body.length > 0 && body.length <= object.maxBytes, 'object_limit');
      counters.acceptedResponseBytes += received; counters.decodedBytes += body.length;
      return parse(body);
    } catch (error) {
      if (error instanceof ReconstructionError) throw error;
      throw new ReconstructionError(controller.signal.aborted ? 'deadline' : 'transport_unavailable');
    } finally {
      clearTimeout(timer); controller.signal.removeEventListener('abort', onAbort); controller.abort();
      if (reader) cancel(reader); else cancel(response?.body);
    }
  };
  read.bindSavedPages = values => {
    need(position === 4 && pageBindings === undefined, 'object_limit');
    pageBindings = checkedSuv62Bindings(values);
  };
  return read;
}

export function checkedSuv62Bindings(values, profile = PROFILE) {
  need(Array.isArray(values) && values.length === 2, 'query_binding_mismatch');
  return values.map((value, index) => {
    const definition = OBJECTS[index + 4], expected = index ? profile.plainQuerySha256 : profile.powerQuerySha256;
    need(object(value) && Object.keys(value).sort().join(',') === 'cacheSha256,querySha256,role,slot'
      && value.role === definition.role && value.querySha256 === expected && /^[a-f0-9]{64}$/.test(value.cacheSha256 ?? '')
      && value.cacheSha256 === (index === 0 ? profile.powerCacheSha256 : profile.plainCacheSha256)
      && value.slot === Number.parseInt(value.cacheSha256.slice(0, 8), 16) % 128, 'query_binding_mismatch');
    return Object.freeze({...value, key: `catalog/partner-cache/ajes/queries/${value.slot}.json`});
  });
}
const SOURCE_FIELDS = new Set(['ID','MARKA_NAME','MODEL_NAME','YEAR','GRADE','KUZOV','ENG_V','PRIV','KPP','TIME','PW','STATUS','COLOR',
  'BODY_TYPE','VEHICLE_CATEGORY','FUEL','AUCTION_TYPE','FINISH','START','IMAGES','EQUIP','KPP_TYPE','TOWN','SERIAL','MILEAGE',
  'AUCTION','LOT','AUCTION_DATE','RATE','MONTH','INFO']);
export function inspectSuv62SavedPage(saved, binding, {expectedObservedAt, now}) {
  const report = {role: binding.role, querySha256: binding.querySha256, cacheSha256: binding.cacheSha256, slot: binding.slot,
    expectedObservedAt, found: false, originalObservationMatched: false, schemaUsable: false, status: 'missing'};
  if (!object(saved)) return {report};
  need(saved.previous === undefined || Array.isArray(saved.previous) && saved.previous.length <= 3, 'saved_page_invalid');
  const candidates = [saved, ...(saved.previous ?? [])];
  const matches = candidates.map((value, position) => ({value, position})).filter(row => row.value?.hash === binding.cacheSha256);
  need(matches.length <= 1, 'saved_page_invalid');
  if (!matches.length) return {report};
  const {value: entry, position} = matches[0], value = entry.value;
  report.found = true; report.position = position;
  const at = Date.parse(value?.observedAt), age = now - at;
  if (!object(value) || value.schemaVersion !== 2 || value.page !== 1 || value.pageSize !== 24
    || !Number.isFinite(age) || age < 0 || typeof value.observedAt !== 'string'
    || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value.observedAt)
    || !Array.isArray(value.sourceFields) || value.sourceFields.length > 128
    || value.sourceFields.some(field => typeof field !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(field))
    || !Array.isArray(value.items) || value.items.length > 24
    || ![value.received,value.rejected].every(count => Number.isSafeInteger(count) && count >= 0 && count <= 24)
    || value.items.length + value.rejected !== value.received) return {report: {...report,status: 'invalid'}};
  const fields = [...new Set(value.sourceFields.map(field => field.toUpperCase()))].sort();
  Object.assign(report, {observedAt: value.observedAt, ageMs: age, originalObservationMatched: value.observedAt === expectedObservedAt,
    sourceFieldCount: fields.length, sourceFields: fields.filter(field => SOURCE_FIELDS.has(field)),
    unknownSourceFieldCount: fields.filter(field => !SOURCE_FIELDS.has(field)).length, bodyTypePresent: fields.includes('BODY_TYPE'),
    received: value.received, rejected: value.rejected, itemCount: value.items.length,
    status: age >= 7 * 86400000 ? 'expired' : value.observedAt === expectedObservedAt ? 'exact_observation' : 'observation_changed'});
  report.schemaUsable = report.status === 'exact_observation';
  const candidateFacts = report.schemaUsable ? value.items.filter(item => object(item)
    && typeof item.make === 'string' && item.make.length <= 160 && typeof item.model === 'string' && item.model.length <= 160
    && Number.isSafeInteger(item.year) && item.year >= 2008 && item.year <= 2027)
    .map(item => ({make: item.make, model: item.model, year: item.year,
      ...(typeof item.sourceBody === 'string' && item.sourceBody.length <= 256 ? {sourceBody: item.sourceBody} : {})})) : undefined;
  // Keep the exact cached AjesLot records private to the VM. No normalization,
  // fixture replacement, ID/image/source value or price is projected in report.
  const admissionItems = binding.role === 'powerList' && report.schemaUsable
    && value.items.length === 24 && value.items.every(object) ? value.items : undefined;
  return {report, fields: report.schemaUsable ? report.sourceFields : undefined, candidateFacts, admissionItems};
}
/** Pure encryption seam. Production supplies the fixed embedded recipient;
 * fixture keys/profiles are injected only by local tests, never by CLI or data. */
export function sealSuv62BodyIdentities({items,binding,observedAt},
  {publicKeyPem=BODY_IDENTITY_PUBLIC_KEY,profile=PROFILE}={}) {
  need(binding?.role==='powerList'&&binding.querySha256===profile.powerQuerySha256
    &&binding.cacheSha256===profile.powerCacheSha256&&binding.slot===Number.parseInt(binding.cacheSha256.slice(0,8),16)%128
    &&profile.runtimeSha===PROFILE.runtimeSha&&observedAt===OBJECTS[4].expectedObservedAt
    &&Array.isArray(items)&&items.length===24,'body_identity_invalid');
  const text=(value,maxBytes,required)=>typeof value==='string'&&Buffer.byteLength(value,'utf8')<=maxBytes
    &&(!required||value.trim().length>0)&&!/[\u0000-\u001f\u007f]/.test(value)&&!/(?:https?:\/\/|file:|data:)/i.test(value);
  const rows=items.map(item=>{
    need(object(item)&&text(item.make,160,true)&&text(item.model,160,true)&&text(item.chassisCode,96,false)
      &&Number.isSafeInteger(item.year)&&item.year>=2008&&item.year<=2027,'body_identity_invalid');
    return {make:item.make,model:item.model,year:item.year,chassisCode:item.chassisCode};
  });
  let plaintext,key;
  try {
    need(typeof publicKeyPem==='string'&&publicKeyPem.length<=4096
      &&publicKeyPem.startsWith('-----BEGIN PUBLIC KEY-----\n')&&publicKeyPem.endsWith('-----END PUBLIC KEY-----\n'),'body_identity_invalid');
    const keyFingerprintSha256=hash(publicKeyPem);
    if(publicKeyPem===BODY_IDENTITY_PUBLIC_KEY)need(keyFingerprintSha256===BODY_IDENTITY_KEY_SHA256,'body_identity_invalid');
    const recipient=crypto.createPublicKey(publicKeyPem);
    need(recipient.asymmetricKeyType==='rsa'&&recipient.asymmetricKeyDetails?.modulusLength===3072
      &&recipient.asymmetricKeyDetails?.publicExponent===65537n,'body_identity_invalid');
    plaintext=Buffer.from(JSON.stringify(rows),'utf8');need(plaintext.length<=12*1024,'body_identity_invalid');
    const aad=JSON.stringify({kind:'japan-suv62-body-identity-v1',runtimeSha:PROFILE.runtimeSha,
      querySha256:binding.querySha256,cacheSha256:binding.cacheSha256,observedAt:OBJECTS[4].expectedObservedAt,rows:24});
    key=crypto.randomBytes(32);const iv=crypto.randomBytes(12);
    const cipher=crypto.createCipheriv('aes-256-gcm',key,iv,{authTagLength:16});
    cipher.setAAD(Buffer.from(aad,'utf8'),{plaintextLength:plaintext.length});
    const ciphertext=Buffer.concat([cipher.update(plaintext),cipher.final()]),tag=cipher.getAuthTag();
    const encryptedKey=crypto.publicEncrypt({key:recipient,padding:crypto.constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key);
    return {version:1,scheme:'RSA-OAEP-SHA256+A256GCM',keyFingerprintFormat:'spki-pem-sha256',keyFingerprintSha256,
      aad,encryptedKey:encryptedKey.toString('base64'),iv:iv.toString('base64'),tag:tag.toString('base64'),ciphertext:ciphertext.toString('base64')};
  } catch(error) {
    if(error instanceof ReconstructionError)throw error;
    throw new ReconstructionError('body_identity_unavailable');
  } finally {key?.fill(0);plaintext?.fill(0);}
}

export async function collectSuv62Reconstruction({readObject, compiler, deadline, now = Date.now}, profile = PROFILE) {
  const inputs = {};
  for (const {role} of OBJECTS.slice(0, 4)) { checkTime(deadline, now); inputs[role] = await readObject(role); }
  const input = validateSuv62Inputs(inputs, profile); checkTime(deadline, now);
  const result = compiler.compile({...input,now:now()}); checkTime(deadline,now);
  need(result?.directorySqlSha256 === profile.directorySqlSha256 && result?.directoryCacheHash === profile.directoryCacheHash,
    'sql_binding_mismatch');
  need(result.status === 'compiled', 'compile_unavailable');
  checkedSuv62Bindings(result.savedPageBindings, profile);
  readObject.bindSavedPages(result.savedPageBindings);
  const bindings = checkedSuv62Bindings(result.savedPageBindings, profile), savedPages = [], sourceSchemas = {}, pageCandidates = {};
  let admissionItems;
  for (const [index, binding] of bindings.entries()) {
    checkTime(deadline, now);
    const inspected = inspectSuv62SavedPage(await readObject(binding.role), binding,
      {expectedObservedAt: OBJECTS[index + 4].expectedObservedAt, now: now()});
    savedPages.push(inspected.report); sourceSchemas[binding.role] = inspected.fields;
    if (inspected.candidateFacts) pageCandidates[binding.role] = inspected.candidateFacts;
    if (binding.role === 'powerList') admissionItems = inspected.admissionItems;
  }
  const final = compiler.compile({...input,now:now(),sourceSchemas,pageCandidates,admissionItems,
    admissionNow: Date.parse(OBJECTS[4].expectedObservedAt), admissionObservedAt: OBJECTS[4].expectedObservedAt}); checkTime(deadline,now);
  need(final?.status === 'compiled' && JSON.stringify(final.savedPageBindings) === JSON.stringify(result.savedPageBindings)
    && Array.isArray(final.bodyPlans) && final.bodyPlans.length === 3, 'compile_unavailable');
  const bodyIdentityEnvelope=admissionItems?sealSuv62BodyIdentities({items:admissionItems,binding:bindings[0],
    observedAt:savedPages[0].observedAt},{profile}):undefined;
  return {...final, savedPages, completed: true,...(bodyIdentityEnvelope?{bodyIdentityEnvelope}:{})};
}

/** Remove the only two granted secrets before git/esbuild subprocesses exist.
 * An injected environment cannot leave a real process credential behind. */
export function takeSuv62Credentials(environment) {
  const captured = {REGCLOUD_S3_ACCESS_KEY_ID: environment?.REGCLOUD_S3_ACCESS_KEY_ID,
    REGCLOUD_S3_SECRET_ACCESS_KEY: environment?.REGCLOUD_S3_SECRET_ACCESS_KEY};
  delete process.env.REGCLOUD_S3_ACCESS_KEY_ID; delete process.env.REGCLOUD_S3_SECRET_ACCESS_KEY;
  return captured;
}

/** Oversized diagnostics fail with bounded metadata only. Neither a ciphertext
 * envelope nor any rejected payload is echoed through an error report. */
export function boundSuv62Report(report) {
  if (Buffer.byteLength(JSON.stringify(report) + '\n') <= LIMIT.outputBytes) return report;
  const count = name => Number.isSafeInteger(report[name]) && report[name] >= 0 ? report[name] : 0;
  return {version: 1, kind: 'japan-suv62-reconstruction-v1', runtimeSha: PROFILE.runtimeSha,
    completed: false, status: 'output_limit', sourceVerified: report.sourceVerified === true,
    objectGets: count('objectGets'), acceptedResponseBytes: count('acceptedResponseBytes'), decodedBytes: count('decodedBytes'),
    supplierRequests: 0, hostRequests: 0, storageWrites: 0, bucketListings: 0, historyReads: 0};
}

export async function reconstructJapanSuv62(runtimeRoot, {environment = process.env, fetcher = globalThis.fetch, now = Date.now} = {}) {
  const report = {version: 1, kind: 'japan-suv62-reconstruction-v1', runtimeSha: PROFILE.runtimeSha,
    runtimeTree: PROFILE.runtimeTree, failedRunId:PROFILE.failedRunId, failedRuntimeSha:PROFILE.failedRuntimeSha,
    expectedDirectorySqlSha256:PROFILE.directorySqlSha256,
    completed: false, status: 'unavailable',
    attribution: 'current_saved_inputs_with_exact_list_observation_checks', historicalInputSnapshotVerified: false, supplierRootCauseEstablished: false,
    schemaEvidenceScope: 'two_already_requested_list_pages', inventoryCoverageVerified: false,
    originalRequestInputsAttested: false, observedAt:new Date(now()).toISOString(),
    queryYearRange: {from: 2008, to: 2027, attribution: 'fixed_2026_defaults_not_original_url_attestation'},
    sourceVerified: false, objectGets: 0, acceptedResponseBytes: 0, decodedBytes: 0,
    supplierRequests: 0, hostRequests: 0, storageWrites: 0, bucketListings: 0, historyReads: 0};
  const deadline = now() + LIMIT.totalMs;
  try {
    const credentials = takeSuv62Credentials(environment);
    const compiler = await prepareSuv62Runtime(runtimeRoot, {deadline, now}); report.sourceVerified = true;
    const readObject = createSuv62Reader({environment: credentials, fetcher, now, deadline, counters: report});
    Object.assign(report, await collectSuv62Reconstruction({readObject, compiler, deadline, now}, PROFILE));
  } catch (error) { report.status = safeCode(error); }
  return boundSuv62Report(report);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    need(process.argv.length === 3, 'arguments');
    const report = await reconstructJapanSuv62(path.resolve(process.argv[2]));
    process.stdout.write(JSON.stringify(report) + '\n');
    if (!report.completed) process.exitCode = 1;
  } catch (error) { process.stdout.write(JSON.stringify({version: 1, kind: 'japan-suv62-reconstruction-v1', completed: false,
    status: safeCode(error), supplierRequests: 0, hostRequests: 0, storageWrites: 0}) + '\n'); process.exitCode = 1; }
}
