import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parserMarketStateModel} from './parser-market-state.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),model=parserMarketStateModel('georgia');
const need=(value,code)=>{if(!value)throw Error('georgia_accepted_reference_'+code);};
const same=(a,b)=>model.digest(a)===model.digest(b);
export const MARKER='.github/market-runs/georgia-accepted-reference-readonly.json';
export const OPERATION='inspect-georgia-accepted-reference-v1';
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-accepted-reference.yml@refs/heads/main';
export const EXPECTED=Object.freeze({generationId:'gen_georgia_50582648151_1',
  manifestSha256:'50491be8a7690f07d7fdaf4c1082c892a065daa9f77d73972b23b20acbdc5e54',
  sourceObservedAt:'2026-12-19T16:41:11.210Z',pricingAsOf:'2026-12-20T09:31:34.673Z',
  sourceRoot:'catalog/market-rebuild/v1/georgia/runs/50406916203/1/source/',
  runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',
  sourceReceiptSha256:'c331441d461b53339a61646b619fcc7bbf0a0506003183c6feb8bc19c97ad928',
  owner:Object.freeze({runId:'50582648151',attempt:'1',revision:'1501f2d5398048967cd2f862631aab47a185a3f4'})});

export function verifyGeorgiaAcceptedReferenceInspection({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect','workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
export function checkedGeorgiaAcceptedReference(value){
  const reference=model.validateReference(value),withoutReceipt=Object.fromEntries(Object.entries(reference).filter(([key])=>key!=='receiptSha256'));
  need(/^[a-f0-9]{64}$/.test(reference.receiptSha256??'')&&same(withoutReceipt,EXPECTED),'identity');return reference;
}
export async function inspectGeorgiaAcceptedReference({environment=process.env,root=ROOT,
  createStorage=createParserMarketRegStorage,verify=verifyGeorgiaAcceptedReferenceInspection}={}){
  const invocation=verify({root,environment}),storage=createStorage({market:'georgia',environment});let reads=0;
  need((await storage.assertPrivateBucket())?.verified===true,'private_bucket');
  const state=model.createState({storage:{read:async key=>{need(key===model.keys.accepted,'read_scope');reads++;return storage.read(key);},
    write:async()=>{throw Error('georgia_accepted_reference_write_forbidden');}}});
  const observed=await state.read('accepted');need(observed.found===true,'accepted_state');const accepted=observed.value;
  const reference=checkedGeorgiaAcceptedReference(accepted.current);
  need(same(invocation,verify({root,environment})),'invocation_changed');
  return {version:1,kind:'georgia-accepted-reference-readonly-v1',market:'georgia',invocation,
    reference,acceptedAt:accepted.acceptedAt??null,storageReads:reads,storageWrites:0,sourceRequests:0,
    hostSessions:0,published:false,completed:true};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  need(process.argv.length===3&&['--verify','--inspect'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,invocation:verifyGeorgiaAcceptedReferenceInspection()})+'\n');
  else{
    let report;
    try{report=await inspectGeorgiaAcceptedReference();}
    catch(error){report={version:1,kind:'georgia-accepted-reference-readonly-v1',market:'georgia',completed:false,
      errorCode:/^(?:georgia_accepted_reference|readonly_invocation|parser_storage)_[a-z0-9_]+$/.test(error?.message??'')
        ?error.message:'georgia_accepted_reference_failed',storageWrites:0,sourceRequests:0,hostSessions:0,published:false};process.exitCode=1;}
    await fs.writeFile('georgia-accepted-reference-readonly.json',JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify({completed:report.completed,errorCode:report.errorCode??null})+'\n');
  }
}
