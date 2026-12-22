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
export const EXPECTED=Object.freeze({generationId:'gen_georgia_50884504705_1',
  manifestSha256:'0b951cc815040151cbde0e553f77cccfa410cde3f7f1b00cde55abac314b72d1',
  sourceObservedAt:'2026-12-21T23:53:11.760Z',pricingAsOf:'2026-12-22T00:17:32.368Z',
  runtimeSha:'1d5bb7455c162a65bf06e1b20f392122badfad66',
  owner:Object.freeze({runId:'50884504705',attempt:'1',revision:'b97159c7eb674bf7c04f5e0dc3da0251cf8dcb26'})});

export function verifyGeorgiaAcceptedReferenceInspection({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect','workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation:OPERATION});
}
export function checkedGeorgiaAcceptedReference(value){
  const reference=model.validateReference(value),known=Object.fromEntries(Object.keys(EXPECTED).map(key=>[key,reference[key]]));
  need(/^[a-f0-9]{64}$/.test(reference.receiptSha256??'')&&/^[a-f0-9]{64}$/.test(reference.sourceReceiptSha256??'')
    &&/^catalog\/market-rebuild\/v1\/georgia\/runs\/[1-9]\d*\/[1-9]\d*\/source\/$/.test(reference.sourceRoot??'')
    &&same(known,EXPECTED),'identity');return reference;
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
