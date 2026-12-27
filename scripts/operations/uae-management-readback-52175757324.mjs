import {createHash} from 'node:crypto';
import {mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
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

export function compareRepairPrices({before,after}) {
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
        outputDirectory:path.join(root,name),names:['GENERATION.json','details.sqlite']});
      const binding=restored.receipt.binding;
      const manifest=JSON.parse(await readFile(restored.paths['GENERATION.json'],'utf8'));
      need(binding.generationId===generationId&&binding.generationManifestSha256===manifestSha256&&binding.runtimeSha===runtimeSha
        &&manifest.generationId===generationId&&manifest.prepared===true&&manifest.sourceObservedAt===current.sourceObservedAt
        &&manifest.source?.receiptSha256===current.sourceReceiptSha256&&manifest.source?.sourceRoot===current.sourceRoot,'manifest');
      return {path:restored.paths['details.sqlite'],manifest,receiptSha256:complete};
    };
    const [published,prepared]=await Promise.all([
      load({name:'published',...current,expectedReceiptSha256:current.receiptSha256}),
      load({name:'prepared',owner:candidateOwner,manifestSha256:candidateManifest,generationId:candidateId,runtimeSha:candidateRuntime}),
    ]);
    const a=new DatabaseSync(published.path,{readOnly:true});
    try{
      const b=new DatabaseSync(prepared.path,{readOnly:true});
      try{
        const result=compareRepairPrices({before:a,after:b});
        const manifestCoverage={published:published.manifest.reconciliation?.pricedRows,
          candidate:prepared.manifest.reconciliation?.pricedRows};
        need(result.previous.rows===28169&&result.candidate.rows===28169
          &&manifestCoverage.published===6&&manifestCoverage.candidate===277,'coverage_binding');
        const final=await readState();
        need(Object.keys(snapshot).every(k=>snapshot[k].sha256===final[k].sha256&&snapshot[k].etag===final[k].etag),'state_changed');
        return {...result,manifestCoverage,status:'observed',currentId,candidateId,candidateManifest,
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
