import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage,parserSourceRoot} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {GEORGIA_SAVED_OBSERVATION,readSavedGeorgiaAnalysis,analyzeGeorgiaHtml} from './georgia-saved-source-analysis.mjs';
import {MYAUTO_ORIGINAL_URL,openGeorgiaMyAutoRedirectSsh,validateMyAutoResponse,myAutoMetadataSha256,classifyMyAutoRedirect}
  from './georgia-myauto-redirect-ssh.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const GEORGIA_FOLLOWUP_MARKER='.github/market-runs/catalog-next-georgia-source-followup.json';
export const GEORGIA_FOLLOWUP_OPERATION='analyze-georgia-saved-listings-and-observed-myauto-redirect-v1';
export const GEORGIA_FOLLOWUP_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-source-followup.yml@refs/heads/main';
export const GEORGIA_FOLLOWUP_REPORT='catalog-next-georgia-source-followup-report.json';
const need=(value,code)=>{if(!value)throw Error('georgia_followup_native_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=value=>Buffer.from(JSON.stringify(value)+'\n');
const SOURCES=['autopapa_georgia_open','myauto_georgia_list'];
const NO_AUTHORITY={diagnosticOnly:true,sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false};
const safe=error=>/^(?:georgia_saved_analysis|georgia_myauto_ssh|georgia_myauto_host|georgia_followup_native|parser_source_storage|parser_market_reg|readonly_invocation)_[a-z0-9_]{1,120}$/.test(error?.message??'')
  ?error.message:'georgia_followup_native_failed';

export function verifyGeorgiaFollowupInvocation({root=ROOT,environment=process.env}={}) {
  need(environment.GITHUB_WORKFLOW_REF===GEORGIA_FOLLOWUP_WORKFLOW&&environment.GITHUB_JOB==='analyze'
    &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:GEORGIA_FOLLOWUP_MARKER,operation:GEORGIA_FOLLOWUP_OPERATION});
}
function responsePublic(metadata,bytes,at) {
  const redirect=classifyMyAutoRedirect(metadata);
  // Only an allowed, query/fragment-free canonical location can be reported.
  // Rejected Location values, request headers and source body never escape.
  return {sequence:metadata.sequence,observedAt:at,httpStatus:metadata.httpStatus,contentType:metadata.contentType,
    bytes:metadata.bodyBytes,rawSha256:metadata.bodySha256,requestUrl:metadata.requestUrl,
    redirect:{locationHeaderCount:metadata.locations.length,allowed:redirect.allowed,reason:redirect.reason,canonicalUrl:redirect.url},
    analysis:analyzeGeorgiaHtml({sourceId:metadata.sourceId,url:metadata.requestUrl,httpStatus:metadata.httpStatus,
      contentType:metadata.contentType,bytes})};
}

/** Historical AutoPapa is read only. MyAuto permits the original GET and one
 * observed canonical redirect, retained/read back before navigation. This
 * entry has no source-page loop, state/CAS, publication or host catalog API. */
export async function runGeorgiaSourceFollowup({root=ROOT,environment=process.env,createStorage=createParserSourceStorage,
  createControls=createParserMarketRegStorage,assertEnabled,readSaved=readSavedGeorgiaAnalysis,legacy,
  openSsh=openGeorgiaMyAutoRedirectSsh,clock=()=>new Date().toISOString()}={}) {
  const invocation=verifyGeorgiaFollowupInvocation({root,environment});
  const identity={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const report={version:1,kind:'georgia-native-saved-source-followup-v1',market:'georgia',invocation,identity,...NO_AUTHORITY,
    targetMinimumModelYear:2015,autopapaProviderRequests:0,myautoProviderRequests:0,hostSessions:0,storageCreateAttempts:0,
    historicalWrites:0,marketStateWrites:0,hostCatalogWrites:0,runtimeChanged:false,activated:false,
    passed:false,completed:false,status:'starting',phase:'owner_controls',savedAutoPapa:null,myautoResponses:[],collectionReceiptSha256:null};
  let session,directory,closed=false,previousTime=-Infinity;
  const now=()=>{const value=clock(),n=Date.parse(value);need(typeof value==='string'&&Number.isFinite(n)
    &&new Date(n).toISOString()===value&&n>=previousTime,'clock');previousTime=n;return value;};
  const close=async()=>{if(session&&!closed){closed=true;await session.close();}};
  try {
    let controls,ownerFailure;const disabled=new Set();
    if(!assertEnabled) {
      controls=createControls({market:'georgia',environment});
      const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
        import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
      assertEnabled=async sourceId=>{await controls.assertPrivateBucket();const value=validateCollectionControls(await controls.readControls());
        return collectionEnabled(value,sourceId);};
    }
    const guard=async sourceId=>{
      need(SOURCES.includes(sourceId),'owner_scope');if(ownerFailure)throw ownerFailure;if(disabled.has(sourceId))return false;
      try {if(await assertEnabled(sourceId)===false){disabled.add(sourceId);return false;}return true;}
      catch(error){if(error?.message==='collection_disabled_by_owner:'+sourceId){disabled.add(sourceId);return false;}
        ownerFailure=Error('georgia_followup_native_owner_unverified');throw ownerFailure;}
    };
    const fresh=()=>need(same(invocation,verifyGeorgiaFollowupInvocation({root,environment})),'source_changed');
    const anyOwner=async()=>{let enabled=false;for(const id of SOURCES)enabled=await guard(id)||enabled;need(enabled,'all_sources_disabled');fresh();};
    await anyOwner();report.startedAt=now();
    if(await guard('autopapa_georgia_open')) {
      report.phase='historical_private_readback';const old=createStorage({market:'georgia',identity:GEORGIA_SAVED_OBSERVATION.identity,environment});
      need(old?.root===parserSourceRoot('georgia',GEORGIA_SAVED_OBSERVATION.identity),'historical_scope');
      if(!legacy){const module=await import('../../apps/web/lib/catalog/autopapa-georgia-source.ts');
        legacy={parse:module.parseAutoPapaGeorgiaListing,pagination:module.autoPapaListingPagination};}
      const analyzed=await readSaved({storage:{root:old.root,assertPrivateBucket:()=>old.assertPrivateBucket(),read:key=>old.read(key)},
        reference:GEORGIA_SAVED_OBSERVATION,legacy});
      need(analyzed?.sourceId==='autopapa_georgia_open'&&analyzed.collectionReceiptSha256===GEORGIA_SAVED_OBSERVATION.collectionSha256
        &&analyzed.rawSha256===GEORGIA_SAVED_OBSERVATION.autopapa.rawSha256&&analyzed.bytes===GEORGIA_SAVED_OBSERVATION.autopapa.bytes
        &&same(analyzed.identity,GEORGIA_SAVED_OBSERVATION.identity)&&analyzed.sourceObservedAt===GEORGIA_SAVED_OBSERVATION.autopapa.observedAt
        &&analyzed.sourceCompleteness===false&&analyzed.publicationAuthority===false&&analyzed.withdrawalAuthority===false,'analysis_binding');
      need(await guard('autopapa_georgia_open'),'owner_disabled');fresh();report.savedAutoPapa=analyzed;
    }
    report.phase='new_private_retention';const storage=createStorage({market:'georgia',identity,environment});
    need(storage?.root===parserSourceRoot('georgia',identity)&&storage.root!==parserSourceRoot('georgia',GEORGIA_SAVED_OBSERVATION.identity),'new_scope');
    await storage.assertPrivateBucket();
    const allowed=new Set(['invocation.json','collection.json',...['1','2'].flatMap(seq=>['raw/myauto-list/'+seq+'.bin',
      'response-receipts/myauto-list/'+seq+'.json'])].map(tail=>storage.root+tail));
    const immutable=async(key,bytes,sourceId)=>{
      need(allowed.has(key),'write_scope');if(sourceId)need(await guard(sourceId),'owner_disabled');else await anyOwner();
      fresh();await storage.assertPrivateBucket();
      if(sourceId)need(await guard(sourceId),'owner_disabled');else await anyOwner();fresh();
      report.storageCreateAttempts++;try{await storage.create(key,Buffer.from(bytes),{ifNoneMatch:'*'});}catch{/* exact private readback resolves an uncertain acknowledgement */}
      const read=await storage.read(key);need(read instanceof Uint8Array&&Buffer.from(read).equals(bytes),'immutable_readback');
      return {key,bytes:bytes.length,sha256:hash(bytes)};
    };
    const invocationPin=await immutable(storage.root+'invocation.json',json({version:1,kind:'georgia-source-followup-invocation-v1',identity,
      startedAt:report.startedAt,history:GEORGIA_SAVED_OBSERVATION,scope:{autopapaNetworkRequests:0,myautoMaximumRequests:2,
        initialUrl:MYAUTO_ORIGINAL_URL,follow:'observed_same_domain_canonical_only',redirect:'manual',credentials:'omit',targetMinimumModelYear:2015},...NO_AUTHORITY}));
    const receipts=[];
    if(await guard('myauto_georgia_list')) {
      directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-source-followup-'));await fs.chmod(directory,0o700);
      await storage.assertPrivateBucket();need(await guard('myauto_georgia_list'),'owner_disabled');fresh();
      report.phase='myauto_host_start';report.hostSessions++;session=await openSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});
      let initial;
      for(const sequence of [1,2]) {
        let params={};
        if(sequence===2) {
          const redirect=classifyMyAutoRedirect(initial);if(!redirect.allowed)break;
          params={initialBodySha256:initial.bodySha256,initialMetadataSha256:myAutoMetadataSha256(initial)};
        }
        report.phase=sequence===1?'myauto_initial_get':'myauto_observed_redirect_get';
        await storage.assertPrivateBucket();need(await guard('myauto_georgia_list'),'owner_disabled');fresh();
        const requestedAt=now();report.myautoProviderRequests++;let response;
        try {response=await session.call(sequence===1?'initial':'follow',params);}
        catch(error) {
          if(error?.message!=='georgia_myauto_host_request_failed')throw error;
          const receipt={version:1,kind:'georgia-source-followup-response-v1',identity,sequence,invocationSha256:invocationPin.sha256,
            requestedAt,receivedAt:null,response:null,raw:null,failure:'request_failed'};
          receipts.push(await immutable(storage.root+'response-receipts/myauto-list/'+sequence+'.json',json(receipt),'myauto_georgia_list'));
          report.myautoResponses.push({sequence,status:'request_failed',bytes:null,rawSha256:null,httpStatus:null});break;
        }
        const receivedAt=now(),{body,...metadata}=response??{};validateMyAutoResponse(metadata);
        need(metadata.sequence===sequence&&body instanceof Uint8Array&&body.length===metadata.bodyBytes&&hash(body)===metadata.bodySha256,'response_binding');
        need(metadata.requestUrl===(sequence===1?MYAUTO_ORIGINAL_URL:classifyMyAutoRedirect(initial).url),'response_url');
        report.phase='myauto_raw_retention';const raw=await immutable(storage.root+'raw/myauto-list/'+sequence+'.bin',Buffer.from(body),'myauto_georgia_list');
        const receipt={version:1,kind:'georgia-source-followup-response-v1',identity,sequence,invocationSha256:invocationPin.sha256,
          requestedAt,receivedAt,response:metadata,raw,failure:null};
        const receiptPin=await immutable(storage.root+'response-receipts/myauto-list/'+sequence+'.json',json(receipt),'myauto_georgia_list');
        receipts.push(receiptPin);
        // Both body AND Location metadata have completed private readback. No
        // redirect interpretation or HTML parser is called before this point.
        const savedRaw=await storage.read(raw.key),savedReceipt=await storage.read(receiptPin.key);
        need(savedRaw instanceof Uint8Array&&savedRaw.length===raw.bytes&&hash(savedRaw)===raw.sha256
          &&savedReceipt instanceof Uint8Array&&hash(savedReceipt)===receiptPin.sha256,'retained_changed');
        const retained=JSON.parse(Buffer.from(savedReceipt));need(same(retained,receipt),'retained_metadata');
        report.myautoResponses.push(responsePublic(retained.response,Buffer.from(savedRaw),receivedAt));
        if(sequence===1)initial=retained.response;
      }
    }
    report.phase='collection_readback';const collection={version:1,kind:'georgia-source-followup-collection-v1',identity,
      invocation:invocationPin,history:report.savedAutoPapa?GEORGIA_SAVED_OBSERVATION:null,sourceReceipts:receipts,
      startedAt:report.startedAt,finishedAt:now(),...NO_AUTHORITY};
    const collectionPin=await immutable(storage.root+'collection.json',json(collection));report.collectionReceiptSha256=collectionPin.sha256;
    // Reopen all newly retained records once more before reporting completion.
    for(const pin of [invocationPin,...receipts,collectionPin]) {
      const bytes=await storage.read(pin.key);need(bytes instanceof Uint8Array&&bytes.length===pin.bytes&&hash(bytes)===pin.sha256,'final_readback');
      if(receipts.includes(pin)){const row=JSON.parse(Buffer.from(bytes));if(row.raw){const raw=await storage.read(row.raw.key);
        need(raw instanceof Uint8Array&&raw.length===row.raw.bytes&&hash(raw)===row.raw.sha256,'final_raw_readback');}}
    }
    await anyOwner();report.phase='host_close';await close();fresh();
    Object.assign(report,{passed:true,completed:true,status:'observed',phase:'complete'});
  } catch(error) {report.status='failed';report.errorCode=safe(error);}
  finally {
    try{await close();}catch(error){report.passed=false;report.completed=false;report.status='failed';report.errorCode=safe(error);}
    if(directory)await fs.rm(directory,{recursive:true,force:true});
  }
  report.finishedAt=now();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  need(process.argv.length===3&&['--verify','--analyze'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({kind:'georgia-source-followup-invocation-v1',verified:true,
    ...verifyGeorgiaFollowupInvocation()})+'\n');
  else {const report=await runGeorgiaSourceFollowup(),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=65536,'report_size');
    await fs.writeFile(GEORGIA_FOLLOWUP_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(GEORGIA_FOLLOWUP_REPORT+'.sha256',hash(bytes)+'  '+GEORGIA_FOLLOWUP_REPORT+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;}
}
