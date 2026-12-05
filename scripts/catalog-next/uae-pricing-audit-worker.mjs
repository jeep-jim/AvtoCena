import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import readline from 'node:readline';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import http from 'node:http';
import https from 'node:https';
import {openUaeSourceDisk} from './uae-source-disk.mjs';
import {openUaeSavedSource} from './uae-intake.mjs';
import {normalizeSavedUaeOffer} from './uae-offer.mjs';
import {auditNeed,auditDigest,UAE_AUDIT_PIN,UAE_AUDIT_IDENTITY,SPEC_FIELDS,auditUaeSavedPricingInputs} from './uae-pricing-audit.mjs';

/** No transport or private credentials are provided to the analysis process. */
export function prohibitAuditWorkerNetwork(){
  const deny=()=>{throw Error('uae_pricing_audit_worker_network_forbidden');};
  globalThis.fetch=deny;http.request=deny;http.get=deny;https.request=deny;https.get=deny;
}

export async function createUaeAuditRuntimeAdapter(runtimeRoot){
  const load=relative=>import(pathToFileURL(path.join(runtimeRoot,relative)).href);
  const [manual,editorial,calculation,evidence,specification,matching]=await Promise.all([
    load('apps/web/lib/catalog/uae-manual-specifications.ts'),load('apps/web/lib/catalog/editorial.ts'),
    load('apps/web/lib/encyclopedia/calculation-index.ts'),load('apps/web/lib/encyclopedia/calculation-evidence.ts'),
    load('apps/web/lib/catalog/specification-evidence-audit.ts'),load('apps/web/lib/catalog/modification-matching.ts'),
  ]);
  auditNeed(JSON.stringify(specification.SPECIFICATION_AUDIT_FIELDS)===JSON.stringify(SPEC_FIELDS),'runtime_fields');
  return Object.freeze({inspect(raw,{observedAt,editorial:editorialIndex,encyclopedia}){
    const normalized=normalizeSavedUaeOffer(raw,observedAt);
    // Exact order from enrichAndAdmitUaeOffer. No calculator/FX/batch is called.
    const manualOffer=manual.applyUaeManualSpecifications(normalized);
    const edited=editorial.applyCatalogEditorial(manualOffer,editorialIndex);
    const enriched=calculation.applyEncyclopediaCalculation(edited,encyclopedia);
    const afterGuard=manual.applyUaeManualSpecifications(enriched);
    return {normalized,enriched,editorialMatch:editorial.matchingEditorial(normalized,editorialIndex),
      modelKey:calculation.modelKey(normalized.make,normalized.model),trimToken:calculation.token(normalized.trim),
      boundBefore:evidence.hasEncyclopediaCalculationEvidence(normalized),
      boundAfter:evidence.hasEncyclopediaCalculationEvidence(enriched),
      boundAfterManualGuard:evidence.hasEncyclopediaCalculationEvidence(afterGuard),
      specifications:SPEC_FIELDS.map(field=>specification.classifySpecificationEvidence(enriched,field)),
      unprovenEnginePrecision:matching.unprovenEnginePrecision(enriched),
      complete:matching.specificationEvidenceComplete(enriched),completeAfterManualGuard:matching.specificationEvidenceComplete(afterGuard)};
  }});
}

export async function loadAuditDispositions(filename){
  const result=new Map();let rows=0;
  const stream=createReadStream(filename,{encoding:'utf8'}),lines=readline.createInterface({input:stream,crlfDelay:Infinity});
  try{for await(const line of lines){
    auditNeed(line.length>0,'disposition_line');let value;try{value=JSON.parse(line);}catch{auditNeed(false,'disposition_json');}
    auditNeed(/^[a-f0-9]{24}$/.test(value.id??'')&&/^\d{1,32}$/.test(value.sourceOfferId??'')
      &&/^[a-f0-9]{64}$/.test(value.sourceSha256??'')&&['admitted','excluded','identical_duplicate'].includes(value.decision),'disposition_shape');
    const queue=result.get(value.id)||[];queue.push(value);result.set(value.id,queue);
    auditNeed(++rows<=UAE_AUDIT_PIN.sourceRows,'disposition_count');
  }}finally{lines.close();stream.destroy();}
  auditNeed(rows===UAE_AUDIT_PIN.sourceRows,'disposition_count');return result;
}

export async function runUaeAuditWorker(config){
  auditNeed(config.version===1&&config.runtimeSha===UAE_AUDIT_PIN.runtimeSha
    &&path.isAbsolute(config.runtimeRoot)&&path.isAbsolute(config.generationDirectory)
    &&path.isAbsolute(config.sourceInput)&&/^[a-f0-9]{64}$/.test(config.sourceInputSha256??'')
    &&Number.isSafeInteger(config.deadlineAt),'worker_input');
  const read=async name=>JSON.parse(await fs.readFile(path.join(config.generationDirectory,name)));
  const [editorial,encyclopedia,reconciliation]=await Promise.all([read('editorial.json'),read('encyclopedia.json'),read('RECONCILIATION.json')]);
  auditNeed(encyclopedia.version===1&&encyclopedia.digest===auditDigest(encyclopedia.models)
    &&reconciliation.generationId===UAE_AUDIT_PIN.generationId,'worker_snapshots');
  const opened=await openUaeSourceDisk({filename:config.sourceInput,expectedSha256:config.sourceInputSha256});
  const source=await openUaeSavedSource({identity:UAE_AUDIT_IDENTITY,storage:opened.storage,now:()=>new Date().toISOString()});
  const dispositions=await loadAuditDispositions(path.join(config.generationDirectory,'DISPOSITIONS.ndjson'));
  const adapter=await createUaeAuditRuntimeAdapter(config.runtimeRoot);
  return auditUaeSavedPricingInputs({source,dispositions,editorial,encyclopedia,reconciliation,adapter,deadlineAt:config.deadlineAt});
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  prohibitAuditWorkerNetwork();let result;
  try{
    auditNeed(process.argv.length===3&&path.isAbsolute(process.argv[2]),'worker_cli');
    const config=JSON.parse(await fs.readFile(process.argv[2]));
    result={completed:true,metrics:await runUaeAuditWorker(config)};
  }catch(error){result={completed:false,errorCode:/^uae_pricing_audit_[a-z_]+$/.test(error?.message??'')?error.message:'uae_pricing_audit_worker_failed'};process.exitCode=1;}
  await fs.writeFile(path.join(process.cwd(),'audit-worker-result.json'),JSON.stringify(result),{flag:'wx',mode:0o600});
}
