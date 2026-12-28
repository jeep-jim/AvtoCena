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

function canonical(value) {
  if(Array.isArray(value))return value.map(canonical);
  if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
  return value;
}

export function exactDuplicateFacts(index,matched) {
  const ids=new Set(matched.map(fact=>JSON.stringify([fact.modelId,fact.variantId])));
  let matching=0,removed=0;
  const models=Object.fromEntries(Object.entries(index.models).map(([key,rows])=>{
    const seen=new Set();
    return [key,rows.filter(row=>{
      if(!ids.has(JSON.stringify([row.modelId,row.variantId])))return true;
      matching++;
      const identity=JSON.stringify(canonical(row));
      if(seen.has(identity)){removed++;return false;}
      seen.add(identity);
      return true;
    })];
  }));
  return {index:{...index,models},matching,removed};
}

export function instrumentAnnualSpecification(source) {
  const points=[
    ["function applyAnnualEncyclopediaCalculation<","let uaeTrace:Record<string,unknown>|null=null;\nfunction applyAnnualEncyclopediaCalculation<"],
    [" if(conflictingVehicleEvidence(offer))return offer;"," if(conflictingVehicleEvidence(offer)){if(uaeTrace)uaeTrace.result='source_evidence_conflict';return offer;}"],
    [" let candidates=specificTrim?exact.filter(compatible):[];"," if(uaeTrace){\n  const fields=['fuel','powertrainKind','drive','transmission','engineCc','powerHp','powerKw','icePowerKw','engineCode','chassisCode','generation'];\n  uaeTrace.annualRows=annual.length;\n  uaeTrace.exactTrimRows=exact.length;\n  uaeTrace.specificTrim=Boolean(specificTrim);\n  uaeTrace.exactEngineCompatibleRows=exact.filter(v=>compatibleEngineFacts(identity,v)).length;\n  uaeTrace.exactCompatibleRows=exact.filter(compatible).length;\n  uaeTrace.constraintConflicts=fields.filter(f=>exact.some(v=>exists(identity[f])&&exists(v.constraints[f])&&\n    !same(f,identity[f],v.constraints[f])&&!roundedJapanVolume(v,f,v.constraints[f])));\n  uaeTrace.donorPowerUnitConflicts=exact.filter(v=>{\n    const hp=Number(v.constraints.powerHp??v.values.powerHp),kw=Number(v.constraints.powerKw??v.values.powerKw);\n    return hp>0&&kw>0&&Math.abs(hp*0.73549875-kw)>0.5;\n  }).length;\n }\n let candidates=specificTrim?exact.filter(compatible):[];"],
    [" if(!singleModification(candidates))return refinementBase;"," if(uaeTrace){uaeTrace.candidates=candidates.length;uaeTrace.technicalMatch=technicalMatch;uaeTrace.specificationMatch=specificationMatch;}\n if(!singleModification(candidates)){if(uaeTrace)uaeTrace.result='modification_not_selected';return refinementBase;}"],
    [" if(!Object.keys(applied).length||(kindRefined&&!applied.powertrainKind))return refinementBase;"," if(!Object.keys(applied).length||(kindRefined&&!applied.powertrainKind)){if(uaeTrace)uaeTrace.result='no_admissible_facts';return refinementBase;}\n if(uaeTrace)uaeTrace.result='facts_applied';"]
  ];
  for(const [from,to] of points){
    need(source.split(from).length===2,'trace_source');
    source=source.replace(from,to);
  }
  return source+"\nexport function traceUaeAnnual(offer:any,index:CalculationIndex){\n const report:Record<string,unknown>={result:'identity_not_available'};\n uaeTrace=report;\n try{applyEncyclopediaCalculation(offer,index);return report;}finally{uaeTrace=null;}\n}\n";
}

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
        outputDirectory:path.join(root,name),names:['GENERATION.json','details.sqlite','encyclopedia.json']});
      const binding=restored.receipt.binding;
      const manifest=JSON.parse(await readFile(restored.paths['GENERATION.json'],'utf8'));
      need(binding.generationId===generationId&&binding.generationManifestSha256===manifestSha256&&binding.runtimeSha===runtimeSha
        &&manifest.generationId===generationId&&manifest.prepared===true&&manifest.sourceObservedAt===current.sourceObservedAt
        &&manifest.source?.receiptSha256===current.sourceReceiptSha256&&manifest.source?.sourceRoot===current.sourceRoot,'manifest');
      const index=JSON.parse(await readFile(restored.paths['encyclopedia.json'],'utf8'));
      need(index.version===1&&index.models&&digest(JSON.stringify(index.models))===index.digest,'encyclopedia');
      return {path:restored.paths['details.sqlite'],manifest,receiptSha256:complete,index};
    };
    const [published,prepared]=await Promise.all([
      load({name:'published',...current,expectedReceiptSha256:current.receiptSha256}),
      load({name:'prepared',owner:candidateOwner,manifestSha256:candidateManifest,generationId:candidateId,runtimeSha:candidateRuntime}),
    ]);
    const a=new DatabaseSync(published.path,{readOnly:true});
    try{
      const b=new DatabaseSync(prepared.path,{readOnly:true});
      try{
        const runtime=path.join(await realpath(process.env.GITHUB_WORKSPACE),'reviewed-uae-runtime');
        const head=execFileSync('git',['rev-parse','HEAD'],{cwd:runtime,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
        need(head===candidateRuntime,'reviewed_runtime');
        const source=path.join(runtime,'apps/web/lib/encyclopedia/calculation-index.ts');
        const traced=path.join(path.dirname(source),'calculation-index.uae-observation.ts');
        await writeFile(traced,instrumentAnnualSpecification(await readFile(source,'utf8')),{mode:0o600,flag:'wx'});
        let applyEncyclopediaCalculation,traceUaeAnnual;
        try { ({applyEncyclopediaCalculation,traceUaeAnnual}=await import(pathToFileURL(traced).href)); }
        finally { await rm(traced,{force:true}); }
        const traces=[];
        const result=compareRepairPrices({before:a,after:b,trace:({before,after})=>{
          const proof=before.operational?.encyclopediaCalculation;
          const fields=['engineCc','powerHp','powerKw','icePowerKw'];
          const matched=fields.flatMap(k=>proof?.provenance?.[k]??[]);
          const dedup=exactDuplicateFacts(prepared.index,matched);
          const originallyMatched=applyEncyclopediaCalculation(structuredClone(after),prepared.index);
          const withoutDuplicates=applyEncyclopediaCalculation(structuredClone(after),dedup.index);
          const recovered=input=>fields.filter(k=>present(before[k])&&input[k]===before[k]);
          const decision=traceUaeAnnual(structuredClone(after),prepared.index);
          traces.push({decision,matchingFacts:dedup.matching,exactDuplicates:dedup.removed,
            originalRecoveredFields:recovered(originallyMatched),deduplicatedRecoveredFields:recovered(withoutDuplicates),
            publishedIndexSame:published.index.digest===prepared.index.digest});
        }});
        need(traces.length===1,'trace_count');
        const manifestCoverage={published:published.manifest.reconciliation?.pricedRows,
          candidate:prepared.manifest.reconciliation?.pricedRows};
        need(result.previous.rows===28169&&result.candidate.rows===28169
          &&manifestCoverage.published===6&&manifestCoverage.candidate===277,'coverage_binding');
        const final=await readState();
        need(Object.keys(snapshot).every(k=>snapshot[k].sha256===final[k].sha256&&snapshot[k].etag===final[k].etag),'state_changed');
        return {...result,traces,manifestCoverage,status:'observed',currentId,candidateId,candidateManifest,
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
    const reason=/^uae_(?:repair_readback|private|state|reg|storage|generation_storage)_[a-z_0-9]+$/.test(error?.message??'')?error.message:'observation_unavailable';
    result={kind,status:'failed',reason};process.exitCode=1;
  }
  const output=JSON.stringify(result)+'\n';
  await writeFile(path.join(process.env.RUNNER_TEMP,'uae-management-readback.json'),output,{mode:0o600,flag:'wx'});
  process.stdout.write(output);
}
