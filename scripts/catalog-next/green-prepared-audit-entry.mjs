import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketScope} from './parser-market-scope.mjs';
import {auditGreenPreparedGeneration} from './green-prepared-audit.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GREEN_PREPARED_AUDIT_MARKER='.github/market-runs/catalog-next-green-prepared-audit.json';
export const GREEN_PREPARED_AUDIT_OPERATION='audit-saved-green-preparation-v1';
export const GREEN_PREPARED_AUDIT_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-green-prepared-audit.yml@refs/heads/main';
export const GREEN_PREPARED_AUDIT_REPORT='catalog-next-green-prepared-audit-report.json';
export const GREEN_PREPARED_AUDIT_REFERENCE=Object.freeze({
 generationId:'gen_green_47543682540_1',manifestSha256:'c29ece8181ed7b62850d0fdc14fd1d3d1556a0e9501ec5b7d15d3d63b1e2d9fb',
 sourceObservedAt:'2026-12-05T14:47:58.129Z',pricingAsOf:'2026-12-05T16:45:27.582Z',
 sourceRoot:'catalog/market-rebuild/v1/green/runs/47532366244/1/source/',
 sourceReceiptSha256:'9c9ca6ca5b7d0475fa36b426f45e704638fdde5dd90fe861aea18673f8a32cbe',
 receiptSha256:'e140f20ef6683e401ba9e9fc46996a973ea85bcc5c6ff60e10404a02a479fb8f',
 runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',
 owner:Object.freeze({runId:'47543682540',attempt:'1',revision:'8f8910addceef6c6b8dcf6276b838446b64794fa'})
});
const need=(value,code)=>{if(!value)throw Error('green_prepared_audit_native_'+code);};
const sha=value=>createHash('sha256').update(value).digest('hex');
const safe=error=>/^(?:green_prepared_audit(?:_native)?|parser_generation|parser_private|parser_reg)_[a-z0-9_:-]{1,120}$/.test(error?.message??'')
 ?error.message:'green_prepared_audit_native_failed';
const restoredNames=new Set(['GENERATION.json','SOURCE.json','RUNTIME_CONTEXT.json','NORMALIZED.json','RECONCILIATION.json',
 'DISPOSITIONS.ndjson','details.sqlite','PRICING_CONTEXT.tar.gz']);

export function verifyGreenPreparedAuditInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_WORKFLOW_REF===GREEN_PREPARED_AUDIT_WORKFLOW&&environment.GITHUB_JOB==='audit'
  &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
 return verifyReadonlyInvocation({root,env:environment,markerPath:GREEN_PREPARED_AUDIT_MARKER,operation:GREEN_PREPARED_AUDIT_OPERATION});
}

/** A single pinned completed generation, private reads only. The audit receives
 * no list, source, FX, host, state mutation, write or delete capability. */
export async function runGreenPreparedAudit({root=ROOT,environment=process.env,createStorage=createParserMarketRegStorage,
 audit=auditGreenPreparedGeneration,clock=()=>new Date().toISOString()}={}){
 const invocation=verifyGreenPreparedAuditInvocation({root,environment}),reference=GREEN_PREPARED_AUDIT_REFERENCE;
 const report={version:1,kind:'green-native-prepared-audit-v1',market:'green',invocation,reference,
  passed:false,completed:false,sourceRequests:0,officialFxRequests:0,hostRequests:0,marketStateWrites:0,
  storageWriteCalls:0,storageDeleteCalls:0,storageReadCalls:0,privacyChecks:0,published:false,activated:false,runtimeChanged:false};
 let directory;
 try{
  need(path.isAbsolute(environment.RUNNER_TEMP??'')&&await fs.realpath(environment.RUNNER_TEMP)===environment.RUNNER_TEMP,'workspace');
  const scope=parserMarketScope('green'),generationRoot=scope.generationRoot(reference.owner),original=createStorage({market:'green',environment});
  const storage=Object.freeze({
   assertPrivateBucket:async()=>{report.privacyChecks++;return original.assertPrivateBucket();},
   getBinary:async key=>{
    scope.key(key);need(typeof key==='string'&&key.startsWith(generationRoot+'/'),'read_scope');
    const suffix=key.slice(generationRoot.length+1),match=/^files\/([^/]+)\/(?:0|[1-9]\d*)-[a-f0-9]{64}$/.exec(suffix);
    need(suffix==='complete.json'||match&&restoredNames.has(match[1]),'read_scope');report.storageReadCalls++;
    const result=await original.read(key);need(result?.found===true&&Buffer.isBuffer(result.data),'read_missing');
    return {data:result.data,size:result.data.length,checksum:sha(result.data)};
   }
  });
  need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
  directory=await fs.mkdtemp(path.join(environment.RUNNER_TEMP,'green-prepared-audit-'));
  const result=await audit({storage,reference,outputDirectory:path.join(directory,'generation')});
  need(result?.kind==='green-prepared-static-audit-v1'&&result.generationId===reference.generationId
   &&result.manifestSha256===reference.manifestSha256&&result.privateReceiptSha256===reference.receiptSha256
   &&result.sourceObservedAt===reference.sourceObservedAt&&result.pricingAsOf===reference.pricingAsOf
   &&result.runtimeReplayed===false&&result.sourceRawFetched===false&&result.priceValuesReported===false
   &&result.offerIdentifiersReported===false&&result.publicationAuthority===false,'audit_result');
  need(JSON.stringify(invocation)===JSON.stringify(verifyGreenPreparedAuditInvocation({root,environment})),'invocation_changed');
  report.audit=result;report.passed=true;report.completed=true;
 }catch(error){report.errorCode=safe(error);}
 finally{if(directory)await fs.rm(directory,{recursive:true,force:true});}
 report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 need(process.argv.length===3&&['--verify','--audit'].includes(process.argv[2]),'mode');
 if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,invocation:verifyGreenPreparedAuditInvocation(),reference:GREEN_PREPARED_AUDIT_REFERENCE})+'\n');
 else{
  const report=await runGreenPreparedAudit(),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=65536,'report_size');
  await fs.writeFile(GREEN_PREPARED_AUDIT_REPORT,bytes,{flag:'wx',mode:0o600});
  await fs.writeFile(GREEN_PREPARED_AUDIT_REPORT+'.sha256',sha(bytes)+'  '+GREEN_PREPARED_AUDIT_REPORT+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;
 }
}
