import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {verifyReadonlyInvocation} from '../lib/readonly-marker-invocation.mjs';
import {createParserMarketRegStorage} from './parser-market-reg-storage.mjs';
import {parseAutoPapaCyclePage,parseAutoPapaListingPage,autoPapaSourceUrl} from './georgia-autopapa-html.mjs';
import {TARGET,KEYS,CYCLE_TARGET,CYCLE_KEYS,cycleBodyPins} from './inspect-georgia-tail-48971479104.mjs';
import {createPagerFence,recordedPins,compareSavedNavigation,createCyclePagerFence,compareCycleNavigation} from './inspect-georgia-pager-48971479104.mjs';

export const MARKER='.github/market-runs/georgia-replay-48971479104-readonly.json';
export const OPERATION='inspect-georgia-replay-48971479104';
export const CYCLE_OPERATION='inspect-georgia-replay-49068806498';
export const CHECK_OPERATION='verify-georgia-replay-49068806498';
// Hashes in the sanitized diagnostic of run 49107778684. No storage locator
// or expected digest comes from the marker.
const RECEIPTS=['eeaaf3632729be4897598eb2006f8491a8f2e7b00f0698e160020da454698b62',
 '6eb26b8e8137658202a836f4ad5b506720c84dcf5f9da2a1647a1dc38c548e2b'];
export const WORKFLOW='jeep-jim/AvtoCena/.github/workflows/inspect-georgia-replay-48971479104.yml@refs/heads/main';
const ROOT=fileURLToPath(new URL('../../',import.meta.url)),KIND='georgia-saved-pair-replay-readonly-v1';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(value,code)=>{if(!value)throw Error('georgia_replay_'+code);};
export function verifyReplayInvocation({root=ROOT,environment=process.env}={}){
 need(environment.GITHUB_ACTIONS==='true'&&environment.GITHUB_EVENT_NAME==='push'
  &&environment.GITHUB_WORKFLOW_REF===WORKFLOW&&environment.GITHUB_JOB==='inspect'
  &&/^[1-9]\d*$/.test(environment.GITHUB_RUN_ID??'')&&Number.isSafeInteger(Number(environment.GITHUB_RUN_ID)),'invocation');
 // Reuse the fixed workflow and artifact path. A dedicated operation in the
 // independently approved marker selects the second, disjoint pair of pages.
 const verify=operation=>verifyReadonlyInvocation({root,env:environment,markerPath:MARKER,operation});
 for(const operation of [OPERATION,CYCLE_OPERATION,CHECK_OPERATION]){
  try{
   const proof=verify(operation);
   return operation===OPERATION?proof:{...proof,operation};
  }catch(error){
   if(error?.message!=='readonly_invocation_marker_contract'||operation===CHECK_OPERATION)throw error;
  }
 }
}




export function replayPair(previous,current){
 const observed=compareSavedNavigation(previous,current);
 need(observed.originalRefusalConfirmed&&observed.sharedScriptResource&&observed.refused.canonicalDetails===0
  &&observed.refused.onlyNextIsSuccessor&&observed.refused.highestLink===1457,'observation');
 const first=parseAutoPapaCyclePage(previous,autoPapaSourceUrl(1449));
 need(first.items.length===8&&first.pagination.nextPage===1450&&first.continuation.highest===1457,'prior');
 const last=parseAutoPapaCyclePage(current,autoPapaSourceUrl(1450),first.continuation);
 need(last.items.length===0&&last.pagination.emptyEvidence?.previousPage===1449&&last.pagination.emptyEvidence.lastNonemptyPage===1449
  &&last.pagination.emptyEvidence.highestAdvertisedPage===1457&&last.pagination.nextPage===1451&&last.pagination.terminal===false,'next');
 return {originalRefusalConfirmed:true,precedingPage:1449,precedingRows:8,emptyPage:1450,emptyRows:0,
  nextPage:1451,highestAdvertisedPage:1457,terminal:false,completenessProven:false,publicationAuthority:false};
}

export function replayCyclePair(previous,current){
 const facts=compareCycleNavigation(previous,current);
 const first=parseAutoPapaCyclePage(previous,autoPapaSourceUrl(1450));
 need(first.items.length===10&&first.pagination.nextPage===1451&&first.continuation.highest>=1451,'prior');
 const result={...facts,priorRows:first.items.length,priorHighest:first.continuation.highest};
 try{
  const last=parseAutoPapaCyclePage(current,autoPapaSourceUrl(1451),first.continuation);
  return {...result,replay:'parsed',rows:last.items.length,nextPage:last.pagination.nextPage,terminal:last.pagination.terminal};
 }catch(error){
  const code=error?.message;
  return {...result,replay:code==='georgia_autopapa_html_challenge'?'challenge':'other_refusal'};
 }
}

export function verifyShortListing(previous,current){
 const old=replayCyclePair(previous,current);
 need(old.replay==='challenge'&&old.priorHighest===1459&&old.refused.canonicalDetails===1
  &&old.sharedLibraryMarkers===1&&!old.visibleInterruption&&!old.interactiveInterruption,'observation');
 const first=parseAutoPapaListingPage(previous,autoPapaSourceUrl(1450));
 const last=parseAutoPapaListingPage(current,autoPapaSourceUrl(1451),first.continuation);
 need(first.items.length===10&&first.pagination.nextPage===1451
  &&last.items.length===1&&last.diagnostics.articleBoundIds===1&&last.pagination.shortListingEvidence?.priorMaxRows===10
  &&last.pagination.shortListingEvidence.previousPage===1450&&last.pagination.shortListingEvidence.highestAdvertisedPage===1459
  &&last.pagination.nextPage===1452&&last.pagination.terminal===false,'next');
 return {originalRefusalConfirmed:true,precedingPage:1450,precedingRows:10,shortPage:1451,shortRows:1,
  nextPage:1452,highestAdvertisedPage:1459,terminal:false,completenessProven:false,publicationAuthority:false};
}

export async function inspectReplay({environment=process.env,fetcher=fetch,clock=Date.now,operation=OPERATION}={}){
 need([OPERATION,CYCLE_OPERATION,CHECK_OPERATION].includes(operation),'operation');
 const cycle=operation!==OPERATION,keys=cycle?CYCLE_KEYS:KEYS;
 const fence=(cycle?createCyclePagerFence:createPagerFence)(fetcher,{clock});
 const report={version:1,kind:KIND,target:{...(cycle?CYCLE_TARGET:TARGET)},completed:false,phase:'privacy',result:null,
  scope:{maxGets:10,readOnly:true,providerRequests:0,hostRequests:0,storageWrites:0,publicationAuthority:false}};
 try{
  const storage=createParserMarketRegStorage({market:'georgia',environment,fetcher:fence.fetch,clock});
  need((await storage.assertPrivateBucket())?.verified===true,'privacy');
  const read=async key=>{
   const row=await storage.read(key,{deadlineAt:fence.deadlineAt});need(row.found===true,'missing');return row.data;
  };
  report.phase='adjacent_receipts';
  const first=await read(keys[0]),last=await read(keys[1]);
  if(operation===CHECK_OPERATION)need(hash(first)===RECEIPTS[0]&&hash(last)===RECEIPTS[1],'observation');
  fence.authorizePair(first,last);
  const bodies=[];
  if(cycle)report.receiptHashes=[hash(first),hash(last)];
  for(const pin of (cycle?cycleBodyPins:recordedPins)(first,last)){
   report.phase=bodies.length===0?'preceding_document':'refused_document';
   const bytes=await read(pin.key);need(bytes.length===pin.bytes&&hash(bytes)===pin.sha256,'body_pin');bodies.push(bytes);
  }
  report.phase='verify_continuation';
  report.result=(operation===CHECK_OPERATION?verifyShortListing:cycle?replayCyclePair:replayPair)(...bodies);
  report.completed=true;report.phase='complete';
 }catch(error){
  const code=Object.getOwnPropertyDescriptor(error??{},'message')?.value;
  report.errorCode=['georgia_autopapa_html_challenge','georgia_autopapa_html_empty_listing_unproven',
   'georgia_autopapa_html_empty_previous','georgia_autopapa_html_empty_scope','georgia_autopapa_html_empty_next',
   'georgia_autopapa_html_empty_terminal','georgia_autopapa_html_empty_pager','georgia_replay_observation',
   'georgia_replay_prior','georgia_replay_next'].includes(code)?code:'georgia_replay_unavailable';
 }
 report.requests=fence.counts();return report;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{
  need(process.argv.length===3&&['--verify','--inspect'].includes(process.argv[2]),'arguments');
  const invocation=verifyReplayInvocation();
  const report=process.argv[2]==='--verify'?{verified:true}:await inspectReplay({operation:invocation.operation});
  need(JSON.stringify(invocation)===JSON.stringify(verifyReplayInvocation()),'native_changed');
  process.stdout.write(JSON.stringify({...report,invocation})+'\n');
  if(!report.verified&&!report.completed)process.exitCode=1;
 }catch{process.stdout.write(JSON.stringify({kind:KIND,completed:false,errorCode:'georgia_replay_unavailable'})+'\n');process.exitCode=1;}
}
