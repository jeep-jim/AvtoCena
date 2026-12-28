import {createHash} from 'node:crypto';
import {mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createUaeRegStorage} from '../catalog-next/uae-reg-storage.mjs';
import {createUaeState} from '../catalog-next/uae-state.mjs';
import {createPrivateUaeGenerationStorage} from '../catalog-next/uae-private-storage.mjs';
import {restorePrivateUaeGeneration} from '../catalog-next/uae-private-generation.mjs';
import {restoreUaeSourceArchive} from '../catalog-next/uae-source-archive.mjs';
import {openUaeSourceDisk} from '../catalog-next/uae-source-disk.mjs';
import {openUaeSavedSource} from '../catalog-next/uae-intake.mjs';

const currentId='gen_uae_52146659834_1';
const currentManifest='28819fca79f4fb3af59c7f9de1437054d32fe42fa77d2e930623ab59899e0cea';
const candidateId='gen_uae_52175757324_1';
const candidateManifest='20ead8812a8546d51973816b7368e71d6920505121803640c12bfef1a55472c3';
const candidateOwner={runId:'52175757324',attempt:'1',revision:'9e075395d8288879980426b1992511fa32085c5a'};
const candidateRuntime='6721b3804bb3d0d5d5668678f90fc0f8b518bab3';
const fields=['engineCc','powerHp','powerKw','icePowerKw','utilizationPowerKw','thirtyMinutePowerKw','fuel','powertrainKind','year','sourcePrice'];
const missingCodes=new Set(['missing_engine_cc','missing_year','missing_power_hp','missing_peak_power','missing_utilization_power_kw',
  'missing_certified_30min_kw','missing_ice_power_kw']);
const total="CAST(json_extract(projection_json,'$.totalRub') AS REAL)";
const seller="CAST(json_extract(projection_json,'$.sellerPriceRub') AS REAL)";
const need=(ok,code)=>{if(!ok)throw Error('uae_repair_readback_'+code);};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const add=(o,k)=>{o[k]=(o[k]??0)+1;};
const present=v=>v!==undefined&&v!==null&&v!==''&&v!==0;

export function compareRepairPrices({before,after,trace}) {
  const coverage=db=>db.prepare('SELECT count(*) AS rows, coalesce(sum('+total+'>0),0) AS priced FROM offers').get();
  const previous=coverage(before),candidate=coverage(after);
  const transitions={priced:0,sellerOnly:0,unpriced:0,absent:0},lostFields={},changedFields={},missing={};
  const oldEvidence=[];
  const target=after.prepare('SELECT '+total+' AS total,'+seller+' AS seller,full_json FROM offers WHERE id=?');
  for(const old of before.prepare('SELECT id,full_json FROM offers WHERE '+total+'>0').iterate()){
    const row=target.get(old.id);
    if(!row){transitions.absent++;continue;}
    if(row.total>0){transitions.priced++;continue;}
    transitions[row.seller>0?'sellerOnly':'unpriced']++;
    const beforeRow=JSON.parse(old.full_json),afterRow=JSON.parse(row.full_json);
    trace?.({before:beforeRow,after:afterRow});
    for(const key of fields){
      if(beforeRow[key]!==afterRow[key])add(changedFields,key);
      if(present(beforeRow[key])&&!present(afterRow[key]))add(lostFields,key);
    }
    const inference=beforeRow.operational?.encyclopediaCalculation;
    const kinds=new Set(['manufacturer','official_registry','manual','owner_reference']);
    const evidenceFor=field=>{
      const sources=inference?.provenance?.[field];
      if(!Array.isArray(sources))return {facts:0,distinctModifications:0,kinds:[]};
      const identities=new Set(sources.filter(s=>s?.modelId&&s?.variantId)
        .map(s=>JSON.stringify([s.modelId,s.variantId])));
      return {facts:sources.length,distinctModifications:identities.size,
        kinds:[...new Set(sources.map(s=>kinds.has(s?.kind)?s.kind:'other'))].sort()};
    };
    oldEvidence.push({matchMethod:['specification_consensus','technical_identity','exact_trim'].includes(inference?.matchMethod)
      ?inference.matchMethod:'unrecorded',engine:evidenceFor('engineCc'),power:evidenceFor('powerHp'),
      candidateEvidencePresent:Boolean(afterRow.operational?.encyclopediaCalculation)});
    const codes=afterRow.calculationSnapshot?.missing;
    const safe=Array.isArray(codes)?new Set(codes.filter(x=>typeof x==='string')):new Set();
    if(!safe.size)add(missing,'no_recorded_code');
    for(const x of safe)add(missing,missingCodes.has(x)?x:'other');
  }
  return {previous:{...previous},candidate:{...candidate},transitions,lostFields,changedFields,missing,oldEvidence};
}


const rawSpecFields={
  displacement:new Set(['displacement','enginecapacity','enginecc','enginedisplacement','enginesize','enginevolume']),
  power:new Set(['bhp','enginepower','horsepower','hp','icepower','kw','power','powerhp','powerkw']),
  technicalIdentity:new Set(['bodycode','chassiscode','enginecode','enginenumber','modelcode','variantcode','vin']),
};
const rawSpecGroups=new Set(['additionaldetails','attributes','details','engine','features','specification','specifications','specs','technical','technicalspecifications','vehicle']);
const sourceKey=value=>typeof value==='string'?value.toLowerCase().replace(/[^a-z0-9]/g,''):'';
const hasValue=value=>typeof value==='number'?Number.isFinite(value)&&value>0:
  typeof value==='string'&&value.trim()!==''&&!/^(?:0|n\/?a|none|null|unknown|[-–—]+)$/i.test(value.trim());

export function parseArchivedVolume(label,value) {
  if(!hasValue(value))return null;
  const raw=String(value).normalize('NFKC').trim();
  const explicit=raw.match(/^(\d{1,5}|\d{1,2} \d{3})\s*(?:cc|cm\^?3|cubic centim(?:e|è)t(?:er|re)s?)$/i);
  const labelled=sourceKey(label)==='enginecc'&&/^\d{1,5}$/.test(raw);
  if(explicit||labelled){
    const cc=Number(explicit?explicit[1].replace(' ',''):raw);
    return cc>0&&cc<=20_000?{kind:'exact_cc',low:cc,high:cc}:null;
  }
  const litres=raw.match(/^(\d{1,2})(?:[.,](\d{1,3}))?\s*(?:l|lit(?:er|re)s?)$/i);
  if(!litres)return null;
  const decimals=litres[2]??'',step=1000/(10**decimals.length);
  const cc=Number(litres[1])*1000+Number(decimals)*step;
  if(cc<=0||cc>20_000)return null;
  return {kind:'rounded_litres',low:Math.ceil(cc-step/2),high:Math.floor(cc+step/2)};
}

/** The public DubiCars feed describes litres in EN/RU and cc in PT.
 * Accept only the documented field and disjoint automotive scales.
 * Both representations are constraints for matching, never exact cc claims. */
export function documentedDubicarsVolume(value) {
  const raw=typeof value==='number'?String(value):typeof value==='string'?value.trim():'';
  if(!/^\d{1,5}(?:[.,]\d{1,3})?$/.test(raw))return null;
  const numeric=Number(raw.replace(',','.'));
  if(numeric>=0.2&&numeric<=20){
    const range=parseArchivedVolume('displacement',raw+' L');
    return range&&{...range,kind:'dubicars_litre_scale'};
  }
  if(!Number.isSafeInteger(numeric)||numeric<200||numeric>20_000)return null;
  const precision=10**(String(numeric).match(/0*$/)[0].length);
  return {kind:'dubicars_cc_scale',low:Math.ceil(numeric-precision/2),high:Math.floor(numeric+precision/2)};
}

export async function observeRawSpecificationHints(rows,sourceOfferId,{onVolume=()=>{}}={}) {
  need(typeof sourceOfferId==='string'&&/^\d{1,32}$/.test(sourceOfferId),'raw_offer_identity');
  let result;
  for await(const raw of rows){
    if(String(raw?.inner_id)!==sourceOfferId)continue;
    need(!result&&raw.data&&String(raw.data.inner_id)===sourceOfferId,'raw_offer_match');
    const data=raw.data;
    const fields=Object.fromEntries(Object.keys(rawSpecFields).map(group=>[group,new Set()]));
    const measured=new Map();
    const collect=(label,value)=>{
      if(!hasValue(value))return;
      const key=sourceKey(label);
      for(const [group,known] of Object.entries(rawSpecFields))if(known.has(key))fields[group].add(key);
      if(rawSpecFields.displacement.has(key)){
        const volume=parseArchivedVolume(label,value);
        if(volume)measured.set(JSON.stringify(volume),volume);
      }
    };
    const visit=(node,depth)=>{
      if(depth>4||!node||typeof node!=='object')return;
      if(Array.isArray(node)){for(const item of node)visit(item,depth+1);return;}
      collect(node.label??node.name??node.key??node.title,node.value??node.text);
      for(const [key,value] of Object.entries(node)){
        collect(key,value);
        if(depth>0||rawSpecGroups.has(sourceKey(key)))visit(value,depth+1);
      }
    };
    visit(data,0);
    const documented=documentedDubicarsVolume(data.displacement);
    if(documented)measured.set(JSON.stringify(documented),documented);
    const trimPair=[data.configuration,data.complectation].map(sourceKey);
    const volume=measured.size===1?[...measured.values()][0]:null;
    if(volume)onVolume(volume);
    const volumeStatus=volume?.kind??(measured.size>1?'conflicting_ranges':fields.displacement.size?'units_unconfirmed':'not_supplied');
    result={matchedRows:1,fieldCounts:Object.fromEntries(Object.entries(fields).map(([group,keys])=>[group,keys.size])),
      distinctSourceEquipment:Boolean(trimPair[0]&&trimPair[1]&&trimPair[0]!==trimPair[1]),
      volumeEvidence:{status:volumeStatus,fields:[...fields.displacement].sort()}};
  }
  need(result,'raw_offer_absent');
  return result;
}

export async function inspectArchivedSpecification({identity,storage,expected,sourceOfferId,onVolume}) {
  const source=await openUaeSavedSource({identity,storage,now:()=>new Date().toISOString()});
  need(source.sourceRoot===expected.sourceRoot&&source.receiptSha256===expected.sourceReceiptSha256
    &&source.sourceObservedAt===expected.sourceObservedAt,'raw_source_binding');
  return observeRawSpecificationHints(source.rows(),sourceOfferId,{onVolume});
}

export function instrumentUaeVolume(source) {
  const declaration='function applyAnnualEncyclopediaCalculation<';
  const selection=' let candidates=specificTrim?exact.filter(compatible):[];';
  need(source.split(declaration).length===2&&source.split(selection).length===2,'volume_trial_source');
  return source.replace(declaration,'let uaeVolumeTrial:any=null;\n'+declaration)
    .replace(selection,`${selection}
 if(uaeVolumeTrial){
  const measured=candidates.map(v=>Number(v.constraints.engineCc??v.values.engineCc));
  const documented=measured.filter(v=>Number.isSafeInteger(v)&&v>0).length;
  const matches=candidates.filter((_,i)=>Number.isSafeInteger(measured[i])
    &&measured[i]>=uaeVolumeTrial.low&&measured[i]<=uaeVolumeTrial.high);
  uaeVolumeTrial.result={candidates:candidates.length,documented,withinVolume:matches.length,selected:false};
  if(documented===candidates.length&&matches.length===1&&singleModification(matches)){
   uaeVolumeTrial.result.selected=true;
   candidates=matches;
  }
 }`)+
    `\nexport function replayUaeVolume(offer:any,index:CalculationIndex,volume:{low:number;high:number}){
 const trial={...volume,result:{candidates:0,documented:0,withinVolume:0,selected:false}};
 uaeVolumeTrial=trial;
 try{
  const enriched=applyEncyclopediaCalculation(offer,index);
  const restored=trial.result.selected?['engineCc','powerHp','powerKw','icePowerKw']
   .filter(field=>!offer[field]&&Number(enriched[field])>0):[];
  return {...trial.result,restored};
 }finally{uaeVolumeTrial=null;}
}\n`;
}

async function trialArchivedVolume({offer,indexFile,volume}) {
  const runtime=path.join(await realpath(process.env.GITHUB_WORKSPACE),'reviewed-uae-runtime');
  const head=execFileSync('git',['rev-parse','HEAD'],{cwd:runtime,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  need(head===candidateRuntime,'reviewed_runtime');
  const source=path.join(runtime,'apps/web/lib/encyclopedia/calculation-index.ts');
  const traced=path.join(path.dirname(source),'calculation-index.uae-volume.ts');
  const index=JSON.parse(await readFile(indexFile,'utf8'));
  need(index.version===1&&index.models&&digest(JSON.stringify(index.models))===index.digest,'encyclopedia');
  await writeFile(traced,instrumentUaeVolume(await readFile(source,'utf8')),{mode:0o600,flag:'wx'});
  try{
    const {replayUaeVolume}=await import(pathToFileURL(traced).href);
    return replayUaeVolume(structuredClone(offer),index,volume);
  }finally{await rm(traced,{force:true});}
}

async function observe() {
  let storageReads=0;
  const storage=createUaeRegStorage({fetcher:(url,options)=>{
    need(['GET','HEAD'].includes(options?.method)&&new URL(url).origin==='https://s3.regru.cloud','request_scope');
    storageReads++;
    return fetch(url,{...options,redirect:'error'});
  }});
  await storage.assertPrivateBucket();
  const state=createUaeState({storage});
  const readState=async()=>Object.fromEntries(await Promise.all(['accepted','intent','lease'].map(async k=>[k,await state.read(k)])));
  const snapshot=await readState();
  const current=snapshot.accepted.value?.current,rollback=snapshot.accepted.value?.rollback;
  need(current?.generationId===currentId&&current.manifestSha256===currentManifest
    &&rollback?.generationId==='gen_uae_51815805664_1'
    &&rollback.manifestSha256==='83ee22a2a65431c58b45ced9886aaf026d7253196624cc2e3355b828eb03b6b4'
    &&snapshot.intent.value?.status==='committed'&&snapshot.lease.value?.status==='released','published_pair');
  const root=await mkdtemp(path.join(await realpath(process.env.RUNNER_TEMP),'uae-repair-readback-'));
  try{
    const load=async({name,owner,expectedReceiptSha256,manifestSha256,generationId,runtimeSha})=>{
      const scoped=createPrivateUaeGenerationStorage({owner,storage});
      // The candidate is unpublished. Its known owner, sealed manifest and
      // current immutable receipt are checked independently before any SQLite read.
      const complete=expectedReceiptSha256??digest((await scoped.getBinary(scoped.root+'/complete.json')).data);
      const restored=await restorePrivateUaeGeneration({storage:scoped,owner,expectedReceiptSha256:complete,
        outputDirectory:path.join(root,name),names:['GENERATION.json','details.sqlite',...(name==='prepared'?['encyclopedia.json']:[])]});
      const binding=restored.receipt.binding;
      const manifest=JSON.parse(await readFile(restored.paths['GENERATION.json'],'utf8'));
      need(binding.generationId===generationId&&binding.generationManifestSha256===manifestSha256&&binding.runtimeSha===runtimeSha
        &&manifest.generationId===generationId&&manifest.prepared===true&&manifest.sourceObservedAt===current.sourceObservedAt
        &&manifest.source?.receiptSha256===current.sourceReceiptSha256&&manifest.source?.sourceRoot===current.sourceRoot,'manifest');
      return {path:restored.paths['details.sqlite'],manifest,receiptSha256:complete,indexFile:restored.paths['encyclopedia.json']};
    };
    const [published,prepared]=await Promise.all([
      load({name:'published',...current,expectedReceiptSha256:current.receiptSha256}),
      load({name:'prepared',owner:candidateOwner,manifestSha256:candidateManifest,generationId:candidateId,runtimeSha:candidateRuntime}),
    ]);
    const a=new DatabaseSync(published.path,{readOnly:true});
    try{
      const b=new DatabaseSync(prepared.path,{readOnly:true});
      try{
        const affected=[];
        const result=compareRepairPrices({before:a,after:b,trace:({before,after})=>{
          need(before.sourceId==='dubicars_uae_exact'&&after.sourceId===before.sourceId
            &&String(after.sourceOfferId)===String(before.sourceOfferId),'raw_offer_source');
          affected.push(after);
        }});
        need(affected.length===1&&result.transitions.sellerOnly===1,'raw_offer_count');
        const manifestCoverage={published:published.manifest.reconciliation?.pricedRows,
          candidate:prepared.manifest.reconciliation?.pricedRows};
        need(result.previous.rows===28169&&result.candidate.rows===28169
          &&result.previous.priced===6&&result.candidate.priced===277
          &&manifestCoverage.published===6&&manifestCoverage.candidate===277,'coverage_binding');
        const archived=await restoreUaeSourceArchive({identity:published.manifest.source.identity,
          storage:storage.source,outputDirectory:path.join(root,'raw-source'),
          expectedSourceReceiptSha256:current.sourceReceiptSha256,deadlineAt:Date.now()+180_000});
        const unsealed=await openUaeSourceDisk({filename:archived.local.filename,expectedSha256:archived.local.sha256});
        let volume;
        const rawSpecification=await inspectArchivedSpecification({identity:unsealed.identity,storage:unsealed.storage,
          expected:current,sourceOfferId:String(affected[0].sourceOfferId),onVolume:value=>{volume=value;}});
        const volumeTrial=volume?await trialArchivedVolume({offer:affected[0],indexFile:prepared.indexFile,volume}):null;
        const final=await readState();
        need(Object.keys(snapshot).every(k=>snapshot[k].sha256===final[k].sha256&&snapshot[k].etag===final[k].etag),'state_changed');
        return {...result,rawSpecification,volumeTrial,manifestCoverage,status:'observed',currentId,candidateId,candidateManifest,
          candidateReceiptSha256:prepared.receiptSha256,storageReads};
      }finally{b.close();}
    }finally{a.close();}
  }finally{await rm(root,{recursive:true,force:true});}
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const kind='uae-management-repair-readback-v1';
  let result;
  try{result={kind,...await observe()};}
  catch(error){
    const reason=/^uae_(?:repair_readback|private|state|reg|storage|generation_storage|source_archive|source_disk|source)_[a-z_0-9]+$/.test(error?.message??'')?error.message:'observation_unavailable';
    result={kind,status:'failed',reason};process.exitCode=1;
  }
  const output=JSON.stringify(result)+'\n';
  await writeFile(path.join(process.env.RUNNER_TEMP,'uae-management-readback.json'),output,{mode:0o600,flag:'wx'});
  process.stdout.write(output);
}
