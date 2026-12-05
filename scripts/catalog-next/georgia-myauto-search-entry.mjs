import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserSourceStorage,parserSourceRoot} from './parser-source-storage.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {MYAUTO_SAVED_SEARCH_DOCUMENT,readSavedMyAutoSearchDiscovery} from './georgia-myauto-discovery.mjs';
import {MYAUTO_SEARCH_OBSERVATION_SOURCE as SOURCE,collectMyAutoSearchObservation,openMyAutoSearchObservation} from './georgia-myauto-search-observation.mjs';
import {openMyAutoSearchObservationSsh,createMyAutoSearchObservationRequest} from './georgia-myauto-search-ssh.mjs';
import {AUTOPAPA_FIRST_URL,AUTOPAPA_HEADERS} from './georgia-autopapa-html.mjs';
import {GEORGIA_AUTOPAPA_SCOPE_SHA256} from './georgia-saved-source.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url)),hash=value=>createHash('sha256').update(value).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),need=(v,c)=>{if(!v)throw Error('georgia_myauto_search_native_'+c);};
const safe=error=>/^(?:georgia_myauto_search_native|georgia_myauto_search_observation|georgia_myauto_search_host|georgia_myauto_search_ssh|georgia_myauto_discovery|myauto_search_structure|parser_source_storage|parser_market_reg|readonly_invocation)_[a-z0-9_]{1,110}$/.test(error?.message??'')?error.message:'georgia_myauto_search_native_failed';
export const MYAUTO_SEARCH_MARKER='.github/market-runs/catalog-next-georgia-myauto-search.json';
export const MYAUTO_SEARCH_OPERATION='observe-confirmed-myauto-search-form-v1';
export const MYAUTO_SEARCH_WORKFLOW='jeep-jim/AvtoCena/.github/workflows/catalog-next-georgia-myauto-search.yml@refs/heads/main';
export const MYAUTO_SEARCH_REPORT='catalog-next-georgia-myauto-search-report.json';
export const AUTOPAPA_FAILED_FIRST_PAGE=Object.freeze({
  identity:Object.freeze({runId:'47546701696',attempt:'1',revision:'f964a84ede8f977a55353927f6fc61f4cc71a54e'}),
  sequence:1,httpStatus:503,bytes:189,rawSha256:'f2be74458da1b827c8613b9a839efd766c8e538e7cf0f72e35e6f11431aad4d4',
  receiptSha256:'2760436231c335df7a2bfdd8323ccb473bd558994913ee82cacfee8dd0ca0be2',
});
export function verifyMyAutoSearchInvocation({root=ROOT,environment=process.env}={}){
  need(environment.GITHUB_WORKFLOW_REF===MYAUTO_SEARCH_WORKFLOW&&environment.GITHUB_JOB==='observe'
    &&environment.GITHUB_EVENT_NAME==='push'&&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??''),'workflow');
  return verifyReadonlyInvocation({root,env:environment,markerPath:MYAUTO_SEARCH_MARKER,operation:MYAUTO_SEARCH_OPERATION});
}
export async function verifySavedMyAutoSearchForm({storage,assertAuthority}={}){
  const {sourceBinding,analysis}=await readSavedMyAutoSearchDiscovery({storage,assertAuthority});
  need(same(sourceBinding.identity,MYAUTO_SAVED_SEARCH_DOCUMENT.identity)&&sourceBinding.collectionSha256===MYAUTO_SAVED_SEARCH_DOCUMENT.collectionSha256
    &&sourceBinding.rawSha256===MYAUTO_SAVED_SEARCH_DOCUMENT.rawSha256,'search_history');
  const forms=analysis.forms.forms.filter(form=>form.method==='GET'&&form.action?.status==='same_myauto_public'
    &&form.action.host==='myauto.ge'&&['/en/s','/en/s/'].includes(form.action.path)
    &&form.controls.some(c=>c.name==='year_from'&&c.available2015===true&&!c.disabled));
  need(forms.length>0,'observed_form_missing');return {sourceBinding,matchingGetForms:forms.length,targetMinimumModelYear:2015,
    observedActionPaths:[...new Set(forms.map(form=>form.action.path))].sort(),requestUrl:SOURCE.url};
}
/** Read-only classification of an already retained failure. No error page text,
 * headers, listing rows, cookies or arbitrary server values reach the report. */
export async function classifyRetainedAutoPapaFailure({storage,assertAuthority=async()=>{},reference=AUTOPAPA_FAILED_FIRST_PAGE}={}){
  const root=parserSourceRoot('georgia',reference.identity);need(storage?.root===root,'failure_storage');
  const read=async(tail,sha)=>{await assertAuthority();await storage.assertPrivateBucket();const bytes=await storage.read(root+tail);
    need(bytes instanceof Uint8Array&&(!sha||hash(bytes)===sha),'failure_pin');await assertAuthority();return Buffer.from(bytes);};
  const receiptBytes=await read('response-receipts/autopapa-list/1.json',reference.receiptSha256),receipt=JSON.parse(receiptBytes);
  need(receipt.version===1&&receipt.kind==='georgia-autopapa-source-response-v1'&&receipt.market==='georgia'
    &&same(receipt.identity,reference.identity)&&receipt.scopeSha256===GEORGIA_AUTOPAPA_SCOPE_SHA256
    &&receipt.sequence===1&&receipt.previousReceiptSha256===null&&receipt.sourceId==='autopapa_georgia_open'
    &&receipt.request?.method==='GET'&&receipt.request.url===AUTOPAPA_FIRST_URL
    &&receipt.request.headersSha256===hash(JSON.stringify(AUTOPAPA_HEADERS))&&receipt.response?.httpStatus===reference.httpStatus
    &&receipt.response.contentType==='text/html'&&receipt.analysis===null&&receipt.failure==='georgia_saved_source_http_status'
    &&receipt.raw?.key===root+'raw/autopapa-list/1.bin'&&receipt.raw.bytes===reference.bytes&&receipt.raw.sha256===reference.rawSha256,'failure_receipt');
  const invocationBytes=await read('invocation.json',receipt.invocationSha256),invocation=JSON.parse(invocationBytes);
  need(invocation.version===1&&invocation.kind==='georgia-autopapa-source-invocation-v1'&&same(invocation.identity,reference.identity)
    &&invocation.scopeSha256===GEORGIA_AUTOPAPA_SCOPE_SHA256&&hash(JSON.stringify(invocation.scope))===GEORGIA_AUTOPAPA_SCOPE_SHA256,'failure_invocation');
  const bytes=await read('raw/autopapa-list/1.bin',reference.rawSha256);need(bytes.length===reference.bytes,'failure_bytes');
  let body='',utf8=true;try{body=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{utf8=false;}
  const indicators={serviceUnavailable:/service\s+unavailable|temporarily\s+unavailable|\b503\b/i.test(body),
    challenge:/cf-chl|captcha|just a moment|challenge-platform/i.test(body),accessDenied:/access\s+denied|request\s+blocked|forbidden/i.test(body),
    rateLimit:/too many requests|rate[ -]?limit/i.test(body),gateway:/bad gateway|upstream|gateway timeout/i.test(body),
    html:/<!doctype\s+html|<html\b|<title\b/i.test(body)};
  return {identity:reference.identity,httpStatus:reference.httpStatus,bytes:reference.bytes,rawSha256:reference.rawSha256,
    receiptSha256:reference.receiptSha256,verifiedObjects:3,utf8,indicators,providerRequests:0,
    sourceCompleteness:false,classification:indicators.challenge?'challenge_marker_observed':indicators.accessDenied?'access_denial_text_observed':
      indicators.serviceUnavailable?'service_unavailable_text_observed':'unclassified_error_body',blockProven:false};
}

export async function runMyAutoSearchObservation({root=ROOT,environment=process.env,createStorage=createParserSourceStorage,
  createControls=createParserMarketRegStorage,assertEnabled,verifyForm=verifySavedMyAutoSearchForm,classifyFailure=classifyRetainedAutoPapaFailure,
  collect=collectMyAutoSearchObservation,open=openMyAutoSearchObservation,openSsh=openMyAutoSearchObservationSsh,clock=()=>new Date().toISOString()}={}){
  const invocation=verifyMyAutoSearchInvocation({root,environment}),identity={runId:environment.GITHUB_RUN_ID,attempt:environment.GITHUB_RUN_ATTEMPT,revision:invocation.sourceSha};
  const report={version:1,kind:'georgia-native-myauto-search-observation-v1',identity,invocation,diagnosticOnly:true,
    sourceCompleteness:false,publicationAuthority:false,withdrawalAuthority:false,providerRequests:0,autopapaRequests:0,
    hostSessions:0,storageCreateAttempts:0,marketStateWrites:0,hostCatalogWrites:0,runtimeChanged:false,activated:false,
    passed:false,completed:false,phase:'owner_controls',form:null,autopapaFailure:null,observation:null,sourceReference:null};
  let session,directory,closed=false,ownerFailure;const close=async()=>{if(session&&!closed){closed=true;await session.close();}};
  try{
    const fresh=()=>need(same(invocation,verifyMyAutoSearchInvocation({root,environment})),'source_changed');
    if(!assertEnabled){const controls=createControls({market:'georgia',environment});await controls.assertPrivateBucket();
      const [{validateCollectionControls},{collectionEnabled}]=await Promise.all([import('../../apps/web/lib/catalog/collection-controls.ts'),import('../../apps/web/lib/catalog/collection-controls-schema.ts')]);
      assertEnabled=async()=>collectionEnabled(validateCollectionControls(await controls.readControls()),SOURCE.sourceId);}
    const guard=async(id=SOURCE.sourceId)=>{need(id===SOURCE.sourceId,'owner_scope');if(ownerFailure)throw ownerFailure;
      try{need(await assertEnabled(id)!==false,'owner_disabled');fresh();return true;}catch(error){ownerFailure=Error(error?.message==='georgia_myauto_search_native_owner_disabled'
        ||error?.message==='collection_disabled_by_owner:'+SOURCE.sourceId?'georgia_myauto_search_native_owner_disabled':'georgia_myauto_search_native_owner_unverified');throw ownerFailure;}};
    await guard();report.startedAt=clock();report.phase='saved_form_evidence';
    const historical=createStorage({market:'georgia',identity:MYAUTO_SAVED_SEARCH_DOCUMENT.identity,environment});
    report.form=await verifyForm({storage:{root:historical.root,read:key=>historical.read(key),assertPrivateBucket:()=>historical.assertPrivateBucket()},assertAuthority:guard});
    need(report.form?.matchingGetForms>0&&report.form.requestUrl===SOURCE.url,'form_result');await guard();
    // Independent read-only evidence must not hold up a current MyAuto request
    // if the historical failure object itself is unavailable or unrecognized.
    try{const old=createStorage({market:'georgia',identity:AUTOPAPA_FAILED_FIRST_PAGE.identity,environment});
      report.autopapaFailure=await classifyFailure({storage:{root:old.root,read:key=>old.read(key),assertPrivateBucket:()=>old.assertPrivateBucket()},assertAuthority:guard});}
    catch(error){report.autopapaFailure={classified:false,errorCode:safe(error),providerRequests:0};}
    await guard();report.phase='private_source';const original=createStorage({market:'georgia',identity,environment});
    need(original.root===parserSourceRoot('georgia',identity),'storage_scope');await original.assertPrivateBucket();
    const allowed=new Set(['invocation.json','collection.json','raw/myauto-list/1.bin','response-receipts/myauto-list/1.json'].map(tail=>original.root+tail));
    const storage={root:original.root,assertPrivateBucket:()=>original.assertPrivateBucket(),read:key=>{need(allowed.has(key),'storage_key');return original.read(key);},
      create:async(key,...args)=>{need(allowed.has(key),'storage_key');await guard();report.storageCreateAttempts++;return original.create(key,...args);}};
    let requested=false;const request=async(url,options)=>{
      need(url===SOURCE.url&&options?.method==='GET'&&options.redirect==='manual'&&options.credentials==='omit'&&options.cache==='no-store'
        &&options.body===undefined&&same([...new Headers(options.headers)],[...new Headers(SOURCE.headers)]),'request_scope');need(!requested,'request_repeated');
      await guard();await original.assertPrivateBucket();await guard();requested=true;
      directory=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-myauto-search-'));await fs.chmod(directory,0o700);fresh();report.hostSessions++;
      session=await openSsh({root,directory,privateKey:environment.SSH_PRIVATE_KEY});const transport=createMyAutoSearchObservationRequest(session);
      await original.assertPrivateBucket();await guard();fresh();report.providerRequests++;return transport(url,options);};
    report.phase='one_public_search_get';const saved=await collect({identity,storage,assertAuthority:guard,request,now:clock});
    report.phase='private_readback';const reopened=await open({identity,storage,expectedCollection:saved.collection});
    need(same(saved,reopened)&&reopened.observations.length===1&&reopened.sourceCompleteness===false&&reopened.diagnosticOnly===true,'readback');
    report.observation=reopened.observations[0];report.sourceReference={identity,sourceRoot:storage.root,collection:reopened.collection,
      observedAt:report.observation.observedAt,sourceCompleteness:false};await guard();await close();fresh();
    Object.assign(report,{passed:true,completed:true,phase:'complete'});
  }catch(error){report.errorCode=safe(error);report.phase='failed';}
  finally{try{await close();}catch(error){report.passed=false;report.completed=false;report.errorCode=safe(error);report.phase='failed';}
    if(directory)await fs.rm(directory,{recursive:true,force:true});}
  report.finishedAt=clock();return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  need(process.argv.length===3&&['--verify','--observe'].includes(process.argv[2]),'mode');
  if(process.argv[2]==='--verify')process.stdout.write(JSON.stringify({verified:true,...verifyMyAutoSearchInvocation()})+'\n');
  else{const report=await runMyAutoSearchObservation(),bytes=Buffer.from(JSON.stringify(report,null,2)+'\n');need(bytes.length<=768*1024,'report_size');
    await fs.writeFile(MYAUTO_SEARCH_REPORT,bytes,{flag:'wx',mode:0o600});await fs.writeFile(MYAUTO_SEARCH_REPORT+'.sha256',hash(bytes)+'  '+MYAUTO_SEARCH_REPORT+'\n',{flag:'wx',mode:0o600});
    process.stdout.write(JSON.stringify({kind:report.kind,passed:report.passed,errorCode:report.errorCode??null,providerRequests:report.providerRequests,
      httpStatus:report.observation?.httpStatus??null,canonicalIds:report.observation?.canonicalIdCount??null,reportSha256:hash(bytes)})+'\n');if(!report.passed)process.exitCode=1;}
}
