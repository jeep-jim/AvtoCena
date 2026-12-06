import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage,parserSourceRoot} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {GEORGIA_SAVED_OBSERVATION,readSavedGeorgiaAnalysis} from './georgia-saved-source-analysis.mjs';
import {AUTOPAPA_SOURCE_ID,AUTOPAPA_FIRST_URL,parseAutoPapaSavedPage,autoPapaSourceUrl,AUTOPAPA_HEADERS} from './georgia-autopapa-html.mjs';
import {normalizeGeorgiaSavedRow} from './georgia-normalized-source.mjs';
import {collectGeorgiaSavedSource,openGeorgiaSavedSource} from './georgia-saved-source.mjs';
import {openGeorgiaAutoPapaSourceSsh,createAutoPapaSshRequest} from './georgia-autopapa-source-ssh.mjs';

const ROOT=path.resolve(fileURLToPath(new URL('../../',import.meta.url)));
export const AUTOPAPA_SOURCE_MARKER='.github/market-runs/catalog-next-georgia-autopapa-source.json';
export const AUTOPAPA_SOURCE_OPERATION='collect-georgia-autopapa-saved-source-v1';
export const AUTOPAPA_SOURCE_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-autopapa-source.yml@refs/heads/main';
export const AUTOPAPA_SOURCE_REPORT='catalog-next-georgia-autopapa-source-report.json';
const need=(value,code)=>{if(!value)throw Error('georgia_autopapa_native_'+code);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=value=>createHash('sha256').update(value).digest('hex');
const safe=error=>/^(?:georgia_saved_source|georgia_saved_analysis|georgia_autopapa_html|georgia_autopapa_host|georgia_autopapa_ssh|georgia_autopapa_native|parser_source_storage|parser_market_reg|readonly_invocation)_[a-z0-9_]{1,120}$/.test(error?.message??'')
  ?error.message:'georgia_autopapa_native_failed';
export function verifyAutoPapaSourceInvocation({root=ROOT,environment=process.env}={}) {
  need(environment.GITHUB_WORKFLOW_REF===AUTOPAPA_SOURCE_WORKFLOW&&environment.GITHUB_JOB==='collect'
    &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:AUTOPAPA_SOURCE_MARKER,operation:AUTOPAPA_SOURCE_OPERATION});
}

/** The actual previously retained page is a regression fixture, not part of the
 * fresh market capture. No source request is needed to validate its parser. */
export async function verifyAutoPapaSavedCalibration({storage,assertAuthority=async()=>{}}={}) {
  const root=parserSourceRoot('georgia',GEORGIA_SAVED_OBSERVATION.identity);need(storage?.root===root,'calibration_scope');
  let raw;await assertAuthority();const verified=await readSavedGeorgiaAnalysis({storage:{root,
    assertPrivateBucket:()=>storage.assertPrivateBucket(),read:async key=>{const bytes=await storage.read(key);
      if(key===root+'raw/autopapa-list/1.bin'&&bytes)raw=Buffer.from(bytes);return bytes;}}});
  await assertAuthority();need(raw&&hash(raw)===GEORGIA_SAVED_OBSERVATION.autopapa.rawSha256,'calibration_pin');
  const parsed=parseAutoPapaSavedPage(raw,AUTOPAPA_FIRST_URL),rows=parsed.items.map(row=>normalizeGeorgiaSavedRow(row,verified.sourceObservedAt));
  const result={sourceObservedAt:verified.sourceObservedAt,collectionSha256:verified.collectionReceiptSha256,rawSha256:hash(raw),bytes:raw.length,
    canonicalRows:rows.length,knownYears:rows.filter(row=>row.offer.year!==null).length,
    knownPrices:rows.filter(row=>row.sourcePriceKnown).length,photoRows:rows.filter(row=>row.offer.images.length>0).length,
    knownIdentities:rows.filter(row=>row.offer.make&&row.offer.model).length,
    currentPage:parsed.pagination.currentPage,nextPage:parsed.pagination.nextPage,articleBoundRows:parsed.diagnostics.articleBoundIds};
  return result;
}

export async function runAutoPapaSavedSource({root=ROOT,environment=process.env,createStorage=createParserSourceStorage,
  createControls=createParserMarketRegStorage,assertEnabled,calibrate=verifyAutoPapaSavedCalibration,
  collect=collectGeorgiaSavedSource,open=openGeorgiaSavedSource,openSsh=openGeorgiaAutoPapaSourceSsh,
  clock=()=>new Date().toISOString(),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),onProgress=async()=>{}}={}) {
  const invocation=verifyAutoPapaSourceInvocation({root,environment}),identity={runId:environment.GITHUB_RUN_ID,
    attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const report={version:1,kind:'georgia-native-autopapa-saved-source-v1',market:'georgia',sourceId:AUTOPAPA_SOURCE_ID,invocation,identity,
    targetMinimumModelYear:2015,sourcePageQuota:null,sourceRowQuota:null,sourceRequests:0,myautoRequests:0,hostSessions:0,
    rawPagesRetained:0,rawRowsObserved:0,storageCreateAttempts:0,marketStateWrites:0,hostCatalogWrites:0,
    runtimeChanged:false,activated:false,publicationAuthority:false,withdrawalAuthority:false,marketCoverageComplete:false,
    sourceCompleteness:false,passed:false,completed:false,phase:'owner_controls',calibration:null,lastPage:null,sourceReference:null};
  let session,transport,directory,closed=false,latched=null;const close=async()=>{if(session&&!closed){closed=true;await session.close();}};
  try {
    const fresh=()=>need(same(invocation,verifyAutoPapaSourceInvocation({root,environment})),'source_changed');
    if(!assertEnabled){const controls=createControls({market:'georgia',environment});
      const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([
        import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
      await controls.assertPrivateBucket();
      // Every guard reads fresh controls. Source writes and every provider GET
      // also have their own explicit private-bucket gate; no five-second cache.
      assertEnabled=async()=>collectionEnabled(validateCollectionControls(await controls.readControls()),AUTOPAPA_SOURCE_ID);
    }
    const guard=async(sourceId=AUTOPAPA_SOURCE_ID)=>{need(sourceId===AUTOPAPA_SOURCE_ID,'owner_scope');if(latched)throw latched;
      try{need(await assertEnabled(sourceId)!==false,'owner_disabled');fresh();return true;}
      catch(error){latched=Error(error?.message==='georgia_autopapa_native_owner_disabled'||error?.message==='collection_disabled_by_owner:'+sourceId
        ?'georgia_autopapa_native_owner_disabled':error?.message?.startsWith('readonly_invocation_')?error.message:'georgia_autopapa_native_owner_unverified');throw latched;}
    };
    await guard();report.startedAt=clock();report.phase='actual_saved_fixture';
    const old=createStorage({market:'georgia',identity:GEORGIA_SAVED_OBSERVATION.identity,environment});
    need(old.root===parserSourceRoot('georgia',GEORGIA_SAVED_OBSERVATION.identity),'calibration_scope');
    report.calibration=await calibrate({storage:{root:old.root,assertPrivateBucket:()=>old.assertPrivateBucket(),read:key=>old.read(key)},assertAuthority:guard});
    need(report.calibration?.collectionSha256===GEORGIA_SAVED_OBSERVATION.collectionSha256&&report.calibration.rawSha256===GEORGIA_SAVED_OBSERVATION.autopapa.rawSha256
      &&report.calibration.bytes===GEORGIA_SAVED_OBSERVATION.autopapa.bytes,'calibration_result');await guard();
    need(report.calibration.canonicalRows===10&&report.calibration.knownYears===10&&report.calibration.knownPrices===8&&report.calibration.photoRows===10
      &&report.calibration.knownIdentities===10&&report.calibration.articleBoundRows===10&&report.calibration.currentPage===1&&report.calibration.nextPage===2,'actual_fixture_mismatch');
    report.phase='fresh_private_source';const original=createStorage({market:'georgia',identity,environment});
    need(original.root===parserSourceRoot('georgia',identity)&&original.root!==old.root,'new_source_scope');await original.assertPrivateBucket();
    const keyAllowed=key=>{need(typeof key==='string'&&key.startsWith(original.root),'storage_scope');const tail=key.slice(original.root.length);
      const page=/^(raw|response-receipts)\/autopapa-list\/([1-9]\d*)\.(bin|json)$/.exec(tail);
      need(['invocation.json','collection.json'].includes(tail)||page&&Number.isSafeInteger(Number(page[2]))
        &&(page[1]==='raw'?page[3]==='bin':page[3]==='json'),'storage_scope');};
    const storage={root:original.root,assertPrivateBucket:()=>original.assertPrivateBucket(),read:key=>{keyAllowed(key);return original.read(key);},
      create:async(key,...args)=>{keyAllowed(key);await guard();report.storageCreateAttempts++;return original.create(key,...args);}};
    let nextPage=1;
    const request=async(url,options)=>{
      need(url===autoPapaSourceUrl(nextPage)&&options?.method==='GET'&&options.redirect==='manual'&&options.credentials==='omit'
        &&options.cache==='no-store'&&options.body===undefined&&same([...new Headers(options.headers)],[...new Headers(AUTOPAPA_HEADERS)]),'request_scope');
      await guard();
      if(!transport){directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-autopapa-source-'));await fs.chmod(directory,0o700);
        fresh();report.hostSessions++;session=await openSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});transport=createAutoPapaSshRequest(session);
        await original.assertPrivateBucket();}
      await guard();fresh();report.sourceRequests++;nextPage++;return transport(url,options);
    };
    report.phase='source_collection';const saved=await collect({identity,storage,assertAuthority:guard,request,now:clock,pause,
      onProgress:async progress=>{need(progress?.phase==='source_page_retained'&&progress.sourceId===AUTOPAPA_SOURCE_ID
        &&Number.isSafeInteger(progress.pageNumber)&&progress.pageNumber>0,'progress_scope');
        report.lastPage={pageNumber:progress.pageNumber,httpStatus:progress.httpStatus,contentType:progress.contentType,bytes:progress.bytes,
          rawSha256:progress.rawSha256,receiptSha256:progress.receiptSha256,canonicalRows:progress.canonicalRows,nextPage:progress.nextPage,failure:progress.failure};
        report.rawPagesRetained+=progress.bytes!==null?1:0;report.rawRowsObserved+=progress.canonicalRows??0;
        await onProgress({...report.lastPage,phase:'source_page_retained'});
      }});
    report.phase='complete_private_replay';const reopened=await open({identity,storage,expectedCollectionSha256:saved.collection.sha256});
    const {pages,...verified}=reopened;need(same(saved,verified)&&saved.captureComplete===true&&saved.marketCoverageComplete===false
      &&saved.sourceCompleteness===false&&saved.providers[1].status==='not_collected'&&saved.providers[1].sourceCount===null
      &&saved.providers[0].pageCount===report.sourceRequests,'saved_source_binding');
    // The opener already checks all raw pages and every continuation. The lazy
    // row iterator is deliberately not repeated for a report-only source job.
    await pages.return?.();await guard();await close();fresh();
    report.sourceReference={identity,sourceRoot:storage.root,collectionSha256:saved.collection.sha256,collectionBytes:saved.collection.bytes,
      sourceObservedAt:saved.sourceObservedAt,sourceStartedAt:saved.sourceStartedAt,sourceFinishedAt:saved.sourceFinishedAt,
      sourceCount:saved.sourceCount,captureComplete:saved.captureComplete,marketCoverageComplete:saved.marketCoverageComplete,
      requiredSourceIds:saved.requiredSourceIds,providers:saved.providers,paginationProof:saved.paginationProof};
    Object.assign(report,{passed:true,completed:true,phase:'complete'});
  }catch(error){report.errorCode=safe(error);report.phase='failed';}
  finally{try{await close();}catch(error){report.passed=false;report.completed=false;report.errorCode=safe(error);report.phase='failed';}
    if(directory)await fs.rm(directory,{recursive:true,force:true});}
  report.finishedAt=clock();return report;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  need(process.argv.length===3&&['--verify','--collect','--collect-on-host'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({kind:'georgia-autopapa-source-invocation-v1',verified:true,...verifyAutoPapaSourceInvocation()})+'\n');
  else {const onProgress=async row=>{if(row.phase==='georgia_source_host_start'||row.phase==='georgia_source_verification'
    ||row.pageNumber===1||row.pageNumber%25===0||row.nextPage===null||row.failure)process.stdout.write(JSON.stringify(row)+'\n');};
    const report=process.argv[2]==='--collect-on-host'
      ?await (await import('./georgia-complete-source-host-controller.mjs')).runGeorgiaAutoPapaSourceOnHost({root:ROOT,
        verifyInvocation:verifyAutoPapaSourceInvocation,onProgress})
      :await runAutoPapaSavedSource({onProgress});
    const bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=65536,'report_size');
    await fs.writeFile(AUTOPAPA_SOURCE_REPORT,bytes,{flag:'wx',mode:0o600});
    await fs.writeFile(AUTOPAPA_SOURCE_REPORT+'.sha256',hash(bytes)+'  '+AUTOPAPA_SOURCE_REPORT+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify(report)+'\n');if(!report.passed)process.exitCode=1;}
}
