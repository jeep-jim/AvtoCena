import {captureInputs,offlineInputs,compareDatabase} from './georgia-pricing-comparison.mjs';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {allowedKey} from './inspect-georgia-45-replay.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserSourceRoot} from './parser-source-storage.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url)),candidate=path.join(root,'pricing-candidate');
const revision='b807322042127b9c29dcbcda415b27a229a4fece',tree='9e0b93c9a09b3436175bcc1fc944549454aa0379';
const baseline=path.join(root,'pricing-baseline'),baselineTree='f549b5ddcc610368706760726c53b79bdc7f282b';
const pin={
  "version": 1,
  "kind": "georgia-cycle-saved-source-plan-v1",
  "market": "georgia",
  "previous": {
    "generationId": "gen_georgia_48038561152_1",
    "manifestSha256": "c5aa0c8249240956aa98834e4269f8e98819af5538cac8ad8eef03e3890583c6",
    "sourceObservedAt": "2026-12-06T10:42:25.698Z",
    "pricingAsOf": "2026-12-06T11:22:14.100Z",
    "sourceRoot": "catalog/market-rebuild/v1/georgia/runs/47640686836/1/source/",
    "receiptSha256": "4b55615887e4b3443a86cf1688b6a1ff2028e9a675da9eaabeda43e7896515b6",
    "runtimeSha": "1d5bb7455c162a65bf06e1b20f392122badfad66",
    "sourceReceiptSha256": "529c79fba5114414338da3631f606d58eeda453a450761ed081592bc35e2250a",
    "owner": {
      "runId": "48038561152",
      "attempt": "1",
      "revision": "d627684cbd97a77ddfdad5239044a8259223b6db"
    }
  },
  "sourceReference": {
    "version": 2,
    "kind": "georgia-provider-preserving-reference-v2",
    "identity": {
      "runId": "50406916203",
      "attempt": "1",
      "revision": "9310d057f623bd12db2f6a171424ef32a384fffc"
    },
    "collectionSha256": "c331441d461b53339a61646b619fcc7bbf0a0506003183c6feb8bc19c97ad928",
    "sourceObservedAt": "2026-12-19T16:41:11.210Z",
    "sourceCount": 14558,
    "providerReferences": [
      {
        "sourceId": "autopapa_georgia_open",
        "identity": {
          "runId": "50406916203",
          "attempt": "1",
          "revision": "9310d057f623bd12db2f6a171424ef32a384fffc"
        },
        "sourceRoot": "catalog/market-rebuild/v1/georgia/runs/50406916203/1/source/providers/autopapa_georgia_open/",
        "collectionSha256": "c3f49186c71d0a0d9a5ac0978aaae8d72e0891a3554a788916010e4d729f33d6"
      }
    ]
  },
  "sourceDescriptorSha256": "199b99366f82f6fd249571d0ee8c542c1b78a59e7084f80717612d75bdf39a6b"
};
const model=parserMarketStateModel('georgia'),ref=pin.sourceReference,provider=ref.providerReferences[0];
const gen=model.generationRoot(pin.previous),source=parserSourceRoot('georgia',ref.identity);
const hash=b=>createHash('sha256').update(b).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error('georgia_dry_'+code);};
export function freshSource(now){
 const age=now-Date.parse(ref.sourceObservedAt);
 return age>=0&&age<48*3600000;
}
function verify(){
 need(freshSource(Date.now()),'source_expired');
 const env=process.env;
 need(env.GITHUB_ACTIONS==='true'&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_JOB==='inspect'
  &&env.GITHUB_WORKFLOW_REF==='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-43-pricing.yml@refs/heads/main'
  &&/^[1-9]\d*$/.test(env.GITHUB_RUN_ID??''),'job');
 const invocation=verifyReadonlyInvocation({root,env,markerPath:'.github/market-runs/georgia-43-pricing-readonly.json',
  operation:'inspect-georgia-45-paired-b8073220'});
 verifyCheckout(candidate,revision,tree);
 verifyCheckout(baseline,ref.identity.revision,baselineTree);
 need(model.digest(JSON.parse(readFileSync(path.join(candidate,'.github/operations/catalog-next/georgia-cycle-saved-source-plan.json'),'utf8')))===model.digest(pin),'pin');
 return invocation;
}
function verifyCheckout(dir,sha,expected){
 const git=args=>execFileSync('/usr/bin/git',['--no-replace-objects','-C',dir,...args],
  {encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 need(git(['rev-parse','HEAD'])===sha&&git(['rev-parse','HEAD^{tree}'])===expected,'candidate');
 git(['diff','--quiet','--no-ext-diff','--no-textconv','HEAD','--']);
}
export function galleryKey(key,files){
 return key===gen+'complete.json'||files.some(name=>key.startsWith(gen+'files/'+name+'/')
  &&/^[0-9]+-[a-f0-9]{64}$/.test(key.slice((gen+'files/'+name+'/').length)));
}
export function facts(row){
 const result={};
 for(const k of ['year','sourcePrice','sellerPriceRub','mileageKm','engineCc','powerHp','powerKw','drive','transmission','fuel','bodyType']){
  const v=row?.[k];
  result[k]=Number.isFinite(v)||typeof v==='string'&&/^(?:petrol|diesel|gasoline|hybrid|electric|automatic|manual|cvt|dct|awd|fwd|rwd|4wd|suv)$/i.test(v)?v:null;
 }
 return {...result,usd:row?.sourceCurrency==='USD',images:row?.images?.length??0};
}
// Fixed buckets only. Do not expose raw provider or staff records.
export function changeKind(field,full){
 if(Object.hasOwn(full.editorialSpecifications??{},field))return 'editorial';
 if(Object.hasOwn(full.savedCalculationPreview?.parameters??{},field))return 'scenario';
 if(field==='fuel'&&full.fuel==null&&full.operational?.fuelDefaultBlocked===true)return 'blockedFuel';
 if((field==='powerHp'||field==='powerKw')&&full[field]==null&&full.operational?.powerSanity?.rejected===true)return 'blockedPower';
 return full[field]==null?'otherMissing':'otherReplacement';
}
export function reviewFields(full){
 const result={};
 const stages=['editorial','annual','preparation','business','active_business','saved_scenario','saved_draft','seller_preview','knowledge','management_scenario','effective'];
 const fields=['year','sourcePrice','sourceCurrency','mileageKm','engineCc','powerHp','powerKw','drive','transmission','fuel','bodyType','powertrainKind','powerSafety','powerUnits','fuelSafety','scenarioEvidence','productionDate','power30MinKw','icePowerKw','vehicleCategory','grossVehicleWeightKg','n1IceFuel'];
 for(const stage of stages){
  const seen=full.operational?.georgiaPricingReview?.[stage];
  if(!Array.isArray(seen))continue;
  const keys=fields.filter(k=>seen.includes(k));
  if(keys.length)result[stage]=keys;
 }
 return result;
}
// Diagnostic inventory only. A literal model key is not an attestation,
// and an annual variant count never authorizes filling a vehicle field.
export function checkedInventory(index,digest){
 need(index?.version===1&&index.models&&typeof index.models==='object'&&!Array.isArray(index.models)
  &&index.digest===digest&&hash(JSON.stringify(index.models))===digest,'inventory');
 return index.models;
}
const token=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'');
// Count only predefined categories. Never emit raw labels, rejection messages
// or index records. These observations cannot provide calculator inputs.
export function labelCoverage(row,full,preview){
 const declaration=full.sourceFuelDeclaration;
 need(declaration===preview.sourceFuelDeclaration,'fuel_parity');
 const blocked=full.operational?.fuelDefaultBlocked===true&&row.fuel!=null;
 const proof=row.operational?.semanticEvidence?.fuel;
 const dual=row.fuel==='petrol/gas';
 if(declaration!==undefined)need(declaration==='petrol_gas'&&row.sourceId==='autopapa_georgia_open'
  &&blocked&&dual&&full.fuel==null&&preview.fuel==null&&proof?.status==='exact'&&proof.value===row.fuel
  &&Array.isArray(proof.rawValues)&&proof.rawValues.length>0&&proof.rawValues.length<=4
  &&proof.rawValues.every(v=>typeof v==='string'&&v.trim().toLowerCase()==='petrol/gas'),'fuel_label');
 const sanity=full.operational?.powerSanity;
 const rejected=sanity?.rejected===true&&row.powerHp!=null&&full.powerHp==null;
 const reasons=['unproven_exact_100_hp','powertrain_identity_conflict','unverified_power_evidence',
  'absolute_power_outlier','large_engine_low_power_requires_review','combustion_power_density_outlier',
  'unverified_combustion_power_outlier','unconfirmed_power_scenario','electrified_power_scenario'];
 const label=row.operational?.semanticEvidence?.engineCc;
 const omitted=label?.source==='autopapa_listing_card_engine'&&label.status==='ambiguous'&&full.sourceEngineLitres===undefined;
 const exact=full.engineCc!=null;
 const electric=full.fuel==='electric'||full.powertrainKind==='electric';
 return {dual,dualDeclared:declaration!==undefined,blockedWithoutLabel:blocked&&declaration===undefined,
  blockedDual:blocked&&dual,blockedLpg:blocked&&row.fuel==='lpg',blockedCng:blocked&&row.fuel==='cng',
  volumeOmittedExact:omitted&&exact,volumeOmittedElectric:omitted&&!exact&&electric,
  volumeOmittedOther:omitted&&!exact&&!electric,powerRejectedOther:rejected&&!reasons.includes(sanity.reason),
  ...Object.fromEntries(reasons.map(reason=>['rejected_'+reason,rejected&&sanity.reason===reason]))};
}
// Inventory, never a selector. Incomplete siblings remain in the pool.
// A sole observed record or a common pair is not proof of a modification.
export function siblingCoverage(row,full,annual){
 const fact=row.operational?.semanticEvidence?.engineCc;
 const labels=fact?.rawValues;
 const tokens=Array.isArray(labels)&&labels.length>0&&labels.length<=4?labels.map(v=>
  typeof v==='string'&&v.length<=20?/^((?:[0-9]|1[0-9]))(?:[.,](\d{1,2}))?\s*l$/i.exec(v.trim()):null):[];
 const numeric=tokens.length>0&&tokens.every(Boolean);
 const nonzero=numeric&&tokens.every(m=>Number(m[1]+(m[2]??''))>0);
 const same=nonzero&&new Set(tokens.map(m=>Number(m[1]+'.'+(m[2]??'0')))).size===1;
 const nominal=fact?.status==='ambiguous'&&fact.source==='autopapa_listing_card_engine';
 const omitted=nominal&&full.sourceEngineLitres===undefined&&full.engineCc==null&&full.fuel!=='electric'&&full.powertrainKind!=='electric';
 const layout=['fuel','drive','transmission','bodyType'];
 const known=v=>v!=null&&v!==''&&v!=='unknown';
 const fits=cc=>tokens.every(m=>Math.round(cc*10**(m[2]?.length??0)/1000)===Number(m[1]+(m[2]??'')));
 const eligible=nominal&&same&&row.sourceId==='autopapa_georgia_open'&&['petrol','diesel'].includes(row.fuel)
  &&layout.every(k=>known(row[k]))&&Number.isSafeInteger(row.year);
 const pool=eligible?annual.filter(v=>{
  const x=v.constraints??{},y=v.values??{};
  for(const data of [x,y]){
   if([...layout,'powertrainKind','engineCode','chassisCode','generation','powerHp','powerKw'].some(k=>
     known(row[k])&&known(data[k])&&row[k]!==data[k]))return false;
   if(data.engineCc>0&&!fits(data.engineCc))return false;
  }
  return true;
 }):[];
 const complete=v=>{
  const x=v.values??{};
  return layout.every(k=>x[k]===row[k])&&Number.isSafeInteger(x.engineCc)&&x.engineCc>0&&
   Number.isFinite(x.powerHp)&&x.powerHp>0&&(x.powerKw==null||x.powerKw>0&&Math.abs(x.powerHp*0.73549875-x.powerKw)<=0.5);
 };
 const supported=pool.length>0&&pool.every(complete);
 const sameOutput=supported&&new Set(pool.map(v=>JSON.stringify([v.values.engineCc,v.values.powerHp,v.values.powerKw??null]))).size===1;
 const unique=sameOutput&&pool.length===1;
 const variant=unique?pool[0]:null;
 const confirmed=field=>variant?.sources?.[field]?.kind==='manufacturer'&&Boolean(variant.sources[field].batchId);
 return {unshownMalformed:omitted&&!numeric,unshownZero:omitted&&numeric&&!nonzero,unshownConflict:omitted&&nonzero&&!same,
  unshownValid:omitted&&same,layoutKnown:eligible,layoutCompatible:pool.length>0,incompleteSibling:pool.length>0&&!supported,
  multipleOutputs:supported&&!sameOutput,sharedOutput:sameOutput&&!unique,oneDocumentedRow:unique,
  oneWithManufacturerPair:unique&&confirmed('engineCc')&&confirmed('powerHp'),
  oneWithOwnerPair:unique&&['engineCc','powerHp'].every(k=>variant.sources?.[k]?.kind==='owner_reference'),
  oneWithKnownPower:unique&&row.powerHp===variant.values.powerHp,oneWithUnknownPower:unique&&row.powerHp==null&&row.powerKw==null,
  freshMileage:!!row.operational?.savedFieldEvidence?.fields?.mileageKm,
  freshGearbox:!!row.operational?.savedFieldEvidence?.fields?.transmission};
}
export function evidenceCoverage(row,full,preview,models){
 const key=token(row.make)+':'+token(row.model);
 const entries=Object.hasOwn(models,key)?models[key]:[];
 need(Array.isArray(entries),'model');
 const year=entries.filter(v=>v.year===row.year);
 const manufacturer=(v,f)=>v.sources?.[f]?.kind==='manufacturer'&&Boolean(v.sources[f].batchId)&&Number(v.values?.[f])>0;
 const technical=year.filter(v=>manufacturer(v,'engineCc')&&(manufacturer(v,'powerHp')||manufacturer(v,'powerKw')));
 const nominal=row.operational?.semanticEvidence?.engineCc;
 const listing=nominal?.source==='autopapa_listing_card_engine'&&nominal.status==='ambiguous';
 const within=technical.filter(v=>listing&&Array.isArray(nominal.rawValues)&&nominal.rawValues.length>0&&nominal.rawValues.every(value=>{
  if(typeof value!=='string')return false;
  const m=/^(\d{1,2})[.,](\d{1,2})\s*l$/i.exec(value.trim());
  return m&&Math.round(v.values.engineCc*10**m[2].length/1000)===Number(m[1]+m[2]);
 }));
 const label=full.sourceEngineLitres;
 need(label===preview.sourceEngineLitres,'volume_parity');
 if(label!==undefined)need(typeof label==='string'&&/^(?:[0-9]|1[0-9])(?:\.\d{1,2})?$/.test(label)&&Number(label)>0
   &&listing&&Array.isArray(nominal.rawValues)&&nominal.rawValues.length>0&&nominal.rawValues.length<=4
   &&nominal.rawValues.every(v=>typeof v==='string'&&v.trim().replace(/\s*l$/i,'').replace(',','.')===label&&/l$/i.test(v.trim()))
   &&row.sourceId==='autopapa_georgia_open'&&row.engineCc==null&&full.engineCc==null&&preview.engineCc==null,'volume_label');
 const alias=row.operational?.semanticEvidence?.fuel?.sourceLabel;
 const plug=typeof alias==='string'&&alias.toLowerCase()==='plug-in hybrid';
 const pairKey=v=>JSON.stringify([v.values.engineCc,v.values.powerHp??null,v.values.powerKw??null]);
 const distinct=new Set(within.map(pairKey));
 const anchored=within.filter(v=>['fuel','transmission','drive'].every(k=>row[k]!=null&&row[k]===v.values[k]));
 return {...siblingCoverage(row,full,year),...labelCoverage(row,full,preview),literalModel:entries.length>0,annualModel:year.length>0,annualFactoryPair:technical.length>0,
  singlePairInRange:distinct.size===1,singleVariantInRange:within.length===1,
  multiplePairsInRange:distinct.size>1,oneAnchoredVariant:anchored.length===1,
  annualCc:year.some(v=>v.values?.engineCc>0),annualPower:year.some(v=>v.values?.powerHp>0||v.values?.powerKw>0),
  annualBoth:year.some(v=>v.values?.engineCc>0&&(v.values?.powerHp>0||v.values?.powerKw>0)),
  nominal:listing,factoryPairInRange:within.length>0,multipleInRange:within.length>1,
  displayedLitres:label!==undefined,plug,plugPreserved:plug&&row.fuel==='hybrid'&&full.fuel==='hybrid'&&preview.fuel==='hybrid',
  fuelBlocked:full.operational?.fuelDefaultBlocked===true&&row.fuel!=null,
  missingCc:full.engineCc==null,missingPower:full.powerHp==null&&full.powerKw==null,
  missingBoth:full.engineCc==null&&full.powerHp==null&&full.powerKw==null};
}
export function audit(prepared,models,compare){
 const coverage={};
 const db=new DatabaseSync(prepared.generation.paths.details,{readOnly:true,allowExtension:false});
 try{
  const q=db.prepare('SELECT full_json,full_sha256,projection_json,projection_sha256,prices_gzip,sha256 FROM offers JOIN city_ledgers USING(id) WHERE id=?');
  const calculation=db.prepare('SELECT json,sha256 FROM calculations WHERE id=?');
  const paths={active_business:0,saved_scenario:0,seller_preview:0,management_scenario:0,none:0};
  const stages={},samples={},fields=['powerHp','powerKw','drive','engineCc','mileageKm','fuel','transmission','sourcePrice','sourceCurrency','year','bodyType','powertrainKind'];
  const counts=Object.fromEntries(fields.map(k=>[k,{source:0,full:0,preview:0,changedFull:0,changedPreview:0,disagreements:0,changedBy:{}}]));
  let supplemented=0,encyclopedia=0,rows=0;
  for(const original of prepared.normalizedSnapshot.items){
   const item=q.get(original.id);
   need(item&&hash(item.full_json)===item.full_sha256&&hash(item.projection_json)===item.projection_sha256,'detail');
   const full=JSON.parse(item.full_json),preview=JSON.parse(item.projection_json);
   need(full.id===original.id&&preview.id===original.id&&full.sourceId===original.sourceId&&full.sourceOfferId===original.sourceOfferId,'identity');
   need(preview.sourceId===original.sourceId&&preview.sourceOfferId===original.sourceOfferId,'preview_identity');
   rows++;
   const review=reviewFields(full);
   for(const [stage,keys] of Object.entries(review)){
    const totals=stages[stage]??={rows:0};
    totals.rows++;
    for(const key of keys)totals[key]=(totals[key]??0)+1;
   }
   if(original.operational?.savedTechnicalEvidence)supplemented++;
   if(full.operational?.encyclopediaCalculation?.filledFields?.length)encyclopedia++;
   for(const k of fields){
    const c=counts[k];
    if(full[k]!=null)c.full++;
    if(preview[k]!=null)c.preview++;
    if(full[k]!==preview[k])c.disagreements++;
    if(original[k]==null)continue;
    c.source++;
    if(full[k]!==original[k]){
     const key=changeKind(k,full);c.changedBy[key]=(c.changedBy[key]??0)+1;c.changedFull++;
    }
    if(preview[k]!==original[k])c.changedPreview++;
   }
   const bytes=gunzipSync(item.prices_gzip);need(hash(bytes)===item.sha256,'ledger');
   const ledger=JSON.parse(bytes),stored=calculation.get(original.id);
   if(stored)need(hash(stored.json)===stored.sha256,'calculation');
   const quote=stored?JSON.parse(stored.json):null,route=quote?quote.path:'none';
   need(typeof route==='string'&&Object.hasOwn(paths,route)&&(!stored||route!=='none')&&
    (stored?quote.calculation.totalRub===ledger.baseRub:ledger.baseRub===null)&&
    Object.hasOwn(ledger.values,'Новокузнецк')&&(stored?ledger.values['Новокузнецк']>0:ledger.values['Новокузнецк']===null),'quote');
   need(full.sourceFuelDeclaration===undefined||route==='none','declared_fuel_quote');
   paths[route]++;
   compare?.(original,route,ledger,review);
   const inventory=evidenceCoverage(original,full,preview,models);
   for(const [key,present] of Object.entries(inventory))coverage[key]=(coverage[key]??0)+Number(present);
   if(original.sourceId!=='autopapa_georgia_open'||!['900410','951653','913483'].includes(original.sourceOfferId))continue;
   samples[original.sourceOfferId]={route,review,inventory,normalized:facts(original),full:facts(full),preview:facts(preview),
    nominal:original.operational?.semanticEvidence?.engineCc?.source==='autopapa_listing_card_engine',
    fromSavedDetail:!!original.operational?.savedTechnicalEvidence,
    fromEncyclopedia:fields.filter(k=>full.operational?.encyclopediaCalculation?.filledFields?.includes(k)),
    cityCovered:Object.hasOwn(ledger.values,'Новокузнецк'),novokuznetskRub:ledger.values['Новокузнецк']??null,baseRub:ledger.baseRub};
  }
  need(rows===ref.sourceCount,'census');return {rows,supplemented,encyclopedia,counts,paths,stages,samples,coverage};
 }finally{db.close();}
}
export async function readPinnedPredecessor(storage){
 need((await storage.assertPrivateBucket())?.verified===true,'privacy');
 const state=model.createState({storage:{read:key=>{need(key===model.keys.accepted,'state');return storage.read(key);},
  write:()=>{throw Error('georgia_dry_readonly');}}});
 const row=await state.read('accepted');
 need(row.found&&model.digest(row.value.current)===model.digest(pin.previous),'predecessor');
 return row.sha256;
}
const runtimeKey=({key,method,maxBytes})=>['runtime',key,method,maxBytes];
const fxUrl='https://www.cbr.ru/scripts/XML_daily.asp';
function validFx(url,options){
 return url===fxUrl&&options.method==='GET'&&options.redirect==='error'&&options.credentials==='omit';
}
// Runs in a distinct process, with no inherited Actions or storage credentials.
// All data is read locally. A missing dependency stops the comparison.
async function control(){
 const {dir,entries,runnerTemp,started,pricingAsOf,generationId}=JSON.parse(readFileSync(0,'utf8'));
 need(process.cwd()===baseline&&path.dirname(dir)===runnerTemp&&path.basename(dir).startsWith('georgia-compare-'),'offline');
 verifyCheckout(baseline,ref.identity.revision,baselineTree);
 const check=()=>{need(freshSource(Date.now())&&Date.now()-started<105*60000,'expired');return true;};
 check();
 const read=offlineInputs(dir,entries);
 const reader=root=>({root,assertPrivateBucket:async()=>read(['privacy']),read:async key=>{
  need(allowedKey(key)&&key.startsWith(root),'offline_key');return read(['source',key]);
 }});
 const load=name=>import(pathToFileURL(path.join(baseline,'scripts/catalog-next',name+'.mjs')).href);
 const native=await load('georgia-native-prepare'),{prepareGeorgiaSavedGeneration}=await load('georgia-prepare');
 const plan=await native.readGeorgiaPreparationPlan(baseline);
 need(hash(readFileSync(path.join(baseline,'.github/operations/catalog-next/georgia-preparation-plan.json')))===
  hash(readFileSync(path.join(candidate,'.github/operations/catalog-next/georgia-preparation-plan.json'))),'runtime_plan');
 let fx=0;
 const prepared=await prepareGeorgiaSavedGeneration({sourceIdentity:ref.identity,sourceStorage:reader(source),
  sourceCollectionSha:ref.collectionSha256,sourceMode:'preserving',openProviderStorage:async p=>{
   need(model.digest(p)===model.digest(provider),'offline_provider');return reader(provider.sourceRoot);},
  runtimeRoot:native.georgiaPricingRuntimeDirectory(runnerTemp),runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  encyclopedia:plan.encyclopedia,outputDirectory:path.join(dir,'control'),generationId,
  assertAuthority:check,readObject:async input=>read(runtimeKey(input)),now:()=>pricingAsOf,
  requestFx:async(url,options)=>{
   need(validFx(url,options)&&++fx===1,'offline_fx');
   const {body,contentType}=read(['fx']);
   return new Response(body,{status:200,headers:contentType?{'content-type':contentType}:{}});
  }});
 check();
 need(prepared.sourceRequests===0&&prepared.storageWrites===0&&prepared.published===false&&fx===1&&
  prepared.generation.reconciliation.pricingAsOf===pricingAsOf&&prepared.generation.reconciliation.excludedRows===0&&
  hash(JSON.stringify(prepared.source))===pin.sourceDescriptorSha256&&prepared.generation.manifest.activationAuthorized===false,'offline_result');
}
async function run(mode,report){
 const invocation=verify();report.invocation=invocation;
 const load=name=>import(pathToFileURL(path.join(candidate,'scripts/catalog-next',name+'.mjs')).href);
 const native=await load('georgia-native-prepare'),runnerTemp=process.env.RUNNER_TEMP;
 if(mode==='--checkout'){await native.checkoutGeorgiaPricingRuntime({root:candidate,runnerTemp});return;}
 need(mode==='--inspect','mode');
 const {prepareGeorgiaSavedGeneration}=await load('georgia-prepare');
 const {createGeorgiaRuntimeReader}=await load('georgia-runtime-context');
 const gallery=await load('georgia-retained-gallery');
 const started=Date.now();
 const check=()=>{need(freshSource(Date.now()),'source_expired');need(Date.now()-started<105*60000&&report.reads<18000,'budget');return true;};
 const fetcher=(url,init)=>{
  check();need(['GET','HEAD'].includes(init.method)&&init.redirect==='error'&&init.body===undefined
   &&url.startsWith('https://s3.regru.cloud/avtocena-staging-8120751')&&new URL(url).hostname==='s3.regru.cloud','transport');
  report.reads++;return fetch(url,init);
 };
 const storage=createParserMarketRegStorage({market:'georgia',fetcher});
 const current=()=>readPinnedPredecessor(storage);
 report.phase='accepted';const accepted=await current();
 const dir=mkdtempSync(path.join(runnerTemp,'georgia-compare-'));
 try{
 const inputs=captureInputs(dir),live=createGeorgiaRuntimeReader({fetcher});
 const assertPrivateBucket=async()=>inputs.save(['privacy'],await storage.assertPrivateBucket());
 const reader=root=>({root,assertPrivateBucket,async read(key){
  need(allowedKey(key)&&key.startsWith(root),'source_scope');
  const row=await storage.read(key);need(row.found,'source_missing');return inputs.save(['source',key],row.data);
 }});
 const read=files=>(key,...args)=>{need(galleryKey(key,files),'gallery_scope');return storage.read(key,...args);};
 const previous={reference:pin.previous,storage:{market:'georgia',assertPrivateBucket,
  read:read(gallery.RETAINED_GALLERY_READ_FILES),readGalleryRepair:read(gallery.RETAINED_GALLERY_REPAIR_READ_FILES)}};
 const owner={runId:process.env.GITHUB_RUN_ID,attempt:'1',revision:invocation.sourceSha};
 const plan=await native.readGeorgiaPreparationPlan(candidate);
 report.phase='replay';
 const prepared=await prepareGeorgiaSavedGeneration({sourceIdentity:ref.identity,sourceStorage:reader(source),
  sourceCollectionSha:ref.collectionSha256,sourceMode:'preserving',openProviderStorage:async p=>{
   need(model.digest(p)===model.digest(provider),'provider');return reader(provider.sourceRoot);},
  runtimeRoot:native.georgiaPricingRuntimeDirectory(runnerTemp),runtimeSha:plan.runtimeSha,runtimeTree:plan.runtimeTree,
  encyclopedia:plan.encyclopedia,outputDirectory:path.join(runnerTemp,'georgia-dry-'+owner.runId),
  generationId:'gen_georgia_'+owner.runId+'_1',acceptedDetails:{previous,owner},
  assertAuthority:check,readObject:async input=>inputs.save(runtimeKey(input),await live(input)),
  requestFx:async(url,options)=>{
   check();need(validFx(url,options)&&report.fxRequests===0,'fx');report.fxRequests++;
   const response=await fetch(url,options);
   need(response.status===200&&!response.redirected&&response.url===fxUrl,'fx_binding');
   inputs.save(['fx'],{body:Buffer.from(await response.clone().arrayBuffer()),contentType:response.headers.get('content-type')});
   return response;
  },
  onProgress:async row=>{if(/^georgia_[a-z_]+$/.test(row.phase))report.phase=row.phase;}
 });
 need(prepared.sourceRequests===0&&prepared.storageWrites===0&&prepared.published===false&&prepared.officialFxRequests===1
  &&hash(JSON.stringify(prepared.source))===pin.sourceDescriptorSha256&&prepared.generation.manifest.activationAuthorized===false,'result');
 report.phase='audit';
 const counts=prepared.generation.reconciliation;
 report.pricing={priced:counts.pricedRows,sellerOnly:counts.sellerOnlyRows,unpriced:counts.unpricedRows,
  excluded:counts.excludedRows,pricingAsOf:counts.pricingAsOf,retainedMyAuto:counts.retainedInputRows};
 check();
 const index=JSON.parse(readFileSync(path.join(prepared.paths.pricingContext,'data','knowledge','encyclopedia','calculation-v1.json'),'utf8'));
 const models=checkedInventory(index,plan.encyclopedia.expectedIndexDigest);
 report.phase='control';
 need(await current()===accepted&&model.digest(verify())===model.digest(invocation),'before_control');
 check();
 const loader=createRequire(path.join(baseline,'package.json')).resolve('tsx');
 const output=execFileSync(process.execPath,['--import',pathToFileURL(loader).href,'--import',
  pathToFileURL(path.join(root,'tests/helpers/offline-fetch.mjs')).href,fileURLToPath(import.meta.url),'--control'],{
   cwd:baseline,env:{PATH:path.dirname(process.execPath)+':/usr/bin:/bin'},
   stdio:['pipe','pipe','ignore'],maxBuffer:1024,input:JSON.stringify({dir,entries:inputs.seal(),runnerTemp,started,
    pricingAsOf:counts.pricingAsOf,generationId:prepared.generation.manifest.generationId})});
 if(output.toString()!=='verified'){
  const code=output.toString();
  throw Error(/^(?:georgia|parser)_[a-z_]{1,90}$/.test(code)?code:'georgia_dry_control_failed');
 }
 check();report.phase='comparison';
 report.baselineRevision=ref.identity.revision;
 report.comparison=compareDatabase(path.join(dir,'control/generation/details.sqlite'),ref.sourceCount,counts.pricedRows,
  visit=>{report.audit=audit(prepared,models,visit);});
 check();
 need(await current()===accepted&&model.digest(verify())===model.digest(invocation),'changed');
 check();
 }finally{rmSync(dir,{force:true,recursive:true});}
 report.elapsedMs=Date.now()-started;report.phase='complete';report.completed=true;
}
if(process.argv[1]===fileURLToPath(import.meta.url)&&process.argv[2]==='--control'){
 try{await control();process.stdout.write('verified');}catch(error){
  process.stdout.write(/^(?:georgia|parser)_[a-z_]{1,90}$/.test(error.message)?error.message:'georgia_dry_offline_failed');
 }
}else if(process.argv[1]===fileURLToPath(import.meta.url)){
 const report={kind:'georgia-45-local-pricing-audit-v1',revision,tree,completed:false,phase:'verify',reads:0,
  published:false,publicationAuthority:false,fxRequests:0,storageWrites:0,providerRequests:0};
 try{await run(process.argv[2],report);}catch(error){
  report.error=/^(?:georgia|parser)_[a-z_]{1,100}$/.test(error.message)?error.message:'unverified';
  process.exitCode=1;
 }
 process.stdout.write(JSON.stringify(report)+'\n');
}
