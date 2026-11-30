import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validateJapanBrowserFinalProofs} from '../scripts/catalog-next/japan-source-price-order-browser.mjs';
import {japanCatalogUiFailureDiagnosticPath} from '../scripts/catalog-next/japan-browser-acceptance.mjs';
import {JAPAN_CATALOG_UI_CONTRACT,japanCatalogUiSelection,verifyJapanCatalogUiAggregate,
 verifyJapanCatalogUiAppend,verifyJapanCatalogUiFreshPage,verifyJapanCatalogUiLayout,
 readJapanCatalogUiLayout,japanCatalogUiAcceptancePassed,runJapanCatalogUiBrowser}
 from '../scripts/catalog-next/japan-catalog-ui-browser.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex'),now=Date.now();
const observedAt=new Date(now-1000).toISOString(),checkedAt=new Date(now).toISOString();
const city='Новокузнецк',selection={city,make:'Audi',market:'japan',powerTo:'160'};
const cursor=(sourcePage=2,page=2)=>`j2.k.${sourcePage}.0.${page}.${hash('query')}.${hash('epoch')}.-`;
const url=extra=>'https://avtocena.com/api/catalog/search?'+new URLSearchParams({...selection,...extra});
const row=i=>({id:'ajes-stats-ui-'+i,make:'Audi',powerHp:i<42?150:null});
const rows=()=>Array.from({length:48},(_,i)=>row(i));
const items=()=>rows().slice(24).map(row=>({id:row.id,market:'japan',make:'AUDI',...(row.powerHp===null?{japanPowerUnknown:true}:{japanSupplierPower:{offerId:row.id,source:'ajes_pw',unit:'hp',hp:row.powerHp}})}));
const aggregate=()=>({total:1334,sectionSum:1334,precision:'source-upper-bound',numericLabel:true,sourcePrecisionPreserved:true,exactAdmittedTotalClaimed:false,
 sections:[{market:'japan',total:1234,precision:'source-upper-bound',numericLabel:true,sourceCount:{status:'bounded',sourceTotal:1234,loadedCount:6,proofKind:'japan-source-count',requestedQueryHash:hash(JSON.stringify({city,make:'Audi',market:'japan'})),observedAt}},
 {market:'china',total:100,precision:'exact',numericLabel:true}]});
const layout=()=>({contract:'rendered-catalog-grid-v1',cards:48,batches:2,nonzeroCards:48,blankChildren:0,holes:0,photoRegions:48,blankPhotoRegions:0,boundedScrolls:16,photoAvailabilityDiagnosticOnly:true,photos:{decoded:45,placeholder:1,pending:1,failed:1}});
const evidence=()=>({status:'recorded',limited:false,omitted:0,received:1,page:1,afterSha256:hash(''),bindingMatched:true,
 receipts:[{table:'stats',kind:'list',pageSize:24,outcome:'fresh',observedAt}]});
function report(){
 const page={observedAt,sourcePages:1,receiptsSha256:hash('receipts'),sourceReceiptsFresh:true,shown:24};
 return {checkedAt,japanNumericCountRequired:true,japanCatalogUiRequired:true,japanCatalogUiPassed:true,checks:{catalogUi:{
  contract:JAPAN_CATALOG_UI_CONTRACT,make:'Audi',city,powerTo:160,documentStatus:200,
  ...verifyJapanCatalogUiAppend({before:rows().slice(0,24),items:items(),after:rows()}),
  aggregate:aggregate(),layout:layout(),directory:[['Audi','audi'],['Mercedes-Benz','mercedes-benz'],['Alfa Romeo','alfa-romeo']].map(([brand,slug],index)=>index?{brand,slug,status:'absent'}:{brand,slug,status:'checked',occurrences:1,labelCanonical:true,hrefCanonical:true,logoCanonical:true,decoded:true}),
  firstPage:{...page,kind:'rendered-ssr',page:1,afterSha256:hash(''),ssrBindingMatched:true},
  nextPage:{...page,kind:'append-api',status:200,stale:false,partial:false,interrupted:false,scanLimited:false,selectionIncomplete:false,total:null},
  cursor:cursor(),continuationCursor:cursor(),nextCursor:cursor(3,3),brandSelectedThroughLogo:true,japanSelectedThroughUi:true,powerSelectedThroughUi:true,
  canonicalSelection:true,uniqueBrandChips:true,followedEmittedCursor:true,explicitApiReads:0,ordinaryAppendRequests:1,liveExhaustiveScan:false,pageErrors:0,alerts:0,failedSearchResponses:0}}};
}

test('one canonical Audi selection follows only its emitted ordinary j2 cursor',()=>{
 assert.equal(japanCatalogUiSelection('/cars?'+new URLSearchParams({city,make:'Audi'}),{market:'all',power:false}),null);
 assert.equal(japanCatalogUiSelection('/cars/japan/Audi?'+new URLSearchParams({city,powerTo:'160'})),null);
 assert.equal(japanCatalogUiSelection(url({page:'2',pageSize:'24',after:cursor()}),{append:true,expectedCursor:cursor()}),cursor());
 for(const extra of [{make:'Audi,AUDI'},{make:'AUDI'},{city:'Москва'},{model:'A4'},{sort:'price'},{bodyType:'suv'},{page:'2'},{powerTo:'161'}])
  assert.throws(()=>japanCatalogUiSelection(url(extra)),/catalog_ui_/);
 for(const bad of [url({})+'&make=AUDI',url({}).replace('avtocena.com','example.com'),url({})+'#section'])assert.throws(()=>japanCatalogUiSelection(bad),/selection/);
 for(const after of [cursor().replace('j2.k.','j3.k.p.'),cursor().replace('.0.2.','.01.2.'),cursor().replace('.0.2.','.25.2.'),cursor().replace('.-', '.'+hash('membership'))])
  assert.throws(()=>japanCatalogUiSelection(url({page:'2',after}),{append:true}),/cursor/);
 assert.throws(()=>japanCatalogUiSelection(url({page:'2',after:cursor(3)}),{append:true,expectedCursor:cursor()}),/emitted_cursor/);
});

test('aggregate sums independent section counts and retains Japan source precision',()=>{
 assert.equal(verifyJapanCatalogUiAggregate(aggregate(),now).total,1334);
 const source=aggregate();source.precision=source.sections[0].precision='source-candidates';source.sections[0].sourceCount.status='source';assert.doesNotThrow(()=>verifyJapanCatalogUiAggregate(source,now));
 for(const change of [v=>v.total++,v=>v.sectionSum++,v=>v.exactAdmittedTotalClaimed=true,v=>v.precision='exact',
  v=>v.sections[0].total=24,v=>v.sections[0].sourceCount.loadedCount=7,v=>v.sections[0].sourceCount.observedAt=new Date(now-30*60_000).toISOString(),
  v=>v.sections[0].sourceCount.requestedQueryHash=hash('another brand'),v=>v.sections[0].numericLabel=false,v=>v.sections.push(v.sections[1])]){
  const changed=aggregate();change(changed);assert.throws(()=>verifyJapanCatalogUiAggregate(changed,now),/catalog_ui_/);
 }
});

test('fresh rendered and append receipts reject stale, partial, missing and excess source reads',()=>{
 assert.equal(verifyJapanCatalogUiFreshPage(evidence(),{ssr:true}).sourcePages,1);
 assert.equal(verifyJapanCatalogUiFreshPage(evidence(),{reads:1,observedAt}).kind,'append-api');
 for(const change of [v=>v.limited=true,v=>v.omitted=1,v=>v.received=2,v=>v.receipts=[],v=>v.receipts=Array(9).fill(v.receipts[0]),v=>v.bindingMatched=false,
  v=>v.receipts[0].outcome='stale',v=>v.receipts[0].reason='visitor_restricted',v=>v.receipts[0].observedAt=new Date(now-30*60_000).toISOString(),
  v=>v.receipts[0].observedAt=new Date(now+60_000).toISOString(),v=>v.receipts[0].pageSize=48]){
  const changed=evidence();change(changed);assert.throws(()=>verifyJapanCatalogUiFreshPage(changed,{ssr:true}),/catalog_ui_/);
 }
 assert.throws(()=>verifyJapanCatalogUiFreshPage(evidence(),{reads:2,observedAt}),/receipt_binding/);
 assert.throws(()=>verifyJapanCatalogUiFreshPage(evidence(),{reads:1,observedAt:checkedAt}),/receipt_binding/);
});

test('real append identity rejects duplicates, power changes, foreign brands and K after U',()=>{
 assert.equal(verifyJapanCatalogUiAppend({before:rows().slice(0,24),items:items(),after:rows()}).loadedAfter,48);
 for(const change of [v=>v.after[30]=v.after[0],v=>v.after.reverse(),v=>v.after[0].make='BMW',v=>v.after[0].powerHp=161,
  v=>v.after[0].powerHp=null,v=>v.items[0].make='BMW',v=>v.items[0].japanSupplierPower.hp=160,
  v=>v.items[0].japanSupplierPower.offerId='another',v=>v.items[0].japanPowerUnknown=true]){
  const input={before:rows().slice(0,24),items:items(),after:rows()};change(input);assert.throws(()=>verifyJapanCatalogUiAppend(input),/catalog_ui_/);
 }
});

test('new profile is mandatory and final clock revalidates counts, receipts and cursor forwardness',()=>{
 assert.equal(japanCatalogUiAcceptancePassed(report()),true);
 for(const change of [r=>delete r.japanNumericCountRequired,r=>r.japanCatalogUiRequired='true',r=>r.japanCatalogUiPassed=false,
  r=>r.checkedAt=new Date(now+30*60_000).toISOString(),r=>r.checks.catalogUi.firstPage.ssrBindingMatched=false,
  r=>r.checks.catalogUi.nextPage.status=409,r=>r.checks.catalogUi.nextPage.stale=true,r=>r.checks.catalogUi.nextPage.scanLimited=true,
  r=>r.checks.catalogUi.nextPage.selectionIncomplete=true,r=>r.checks.catalogUi.nextPage.sourcePages=9,
  r=>r.checks.catalogUi.uniqueBrandChips=false,r=>r.checks.catalogUi.directory[0].occurrences=2,r=>r.checks.catalogUi.explicitApiReads=1,
  r=>r.checks.catalogUi.nextCursor=cursor(2,3),r=>r.checks.catalogUi.nextCursor=cursor(3,3).replace(hash('epoch'),hash('changed')),
  r=>r.checks.catalogUi.powers[0]=160,r=>r.checks.catalogUi.aggregate.sectionSum++]){
  const changed=report();change(changed);assert.equal(japanCatalogUiAcceptancePassed(changed),false);
 }
 const knownToUnknown=report();knownToUnknown.checks.catalogUi.nextCursor=cursor(1,3).replace('j2.k.','j2.u.');assert.equal(japanCatalogUiAcceptancePassed(knownToUnknown),true);
 const last=report();last.checks.catalogUi.nextCursor=null;assert.equal(japanCatalogUiAcceptancePassed(last),true);
});

test('grid requires real nonblank geometry but photo availability remains diagnostic',()=>{
 assert.doesNotThrow(()=>verifyJapanCatalogUiLayout(layout()));
 const unavailable=layout();unavailable.photos={decoded:0,placeholder:0,pending:24,failed:24};assert.doesNotThrow(()=>verifyJapanCatalogUiLayout(unavailable));
 for(const change of [v=>v.nonzeroCards=47,v=>v.blankChildren=1,v=>v.holes=1,v=>v.blankPhotoRegions=1,v=>v.photos.decoded--,v=>v.boundedScrolls=49]){
  const changed=layout();change(changed);assert.throws(()=>verifyJapanCatalogUiLayout(changed),/layout/);
  const changedReport=report();changedReport.checks.catalogUi.layout=changed;assert.equal(japanCatalogUiAcceptancePassed(changedReport),false);
 }
});

test('actual layout observer detects a missing tile and a geometry hole without retries or API reads',async()=>{
 const css={display:'grid',visibility:'visible',gridTemplateColumns:'300px 300px 300px',rowGap:'12px'};
 const cards=Array.from({length:48},(_,i)=>{const image={complete:true,naturalWidth:400,getBoundingClientRect:()=>({width:300,height:200})};
  const media={getBoundingClientRect:()=>({width:300,height:200}),querySelector:selector=>selector===':scope > img'?image:null,querySelectorAll:()=>[]};
  return {textContent:'Audi 150 л.с.',matches:selector=>selector!=='.ac-catalog-list-row',querySelector:()=>media,
   getBoundingClientRect:()=>({left:(i%3)*312,top:Math.floor(i/3)*412,bottom:Math.floor(i/3)*412+400,width:300,height:400})};});
 const batches=[{children:cards.slice(0,24)},{children:cards.slice(24)}];let scrolls=0;
 const saved=Object.fromEntries(['document','getComputedStyle','requestAnimationFrame'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 try{globalThis.document={querySelector:()=>({querySelectorAll:selector=>selector==='[data-catalog-batch]'?batches:cards})};globalThis.getComputedStyle=()=>css;globalThis.requestAnimationFrame=callback=>callback();
  const view={locator:()=>({locator:()=>({nth:()=>({scrollIntoViewIfNeeded:async()=>{scrolls++;}})})}),evaluate:async fn=>fn()};
  const valid=await readJapanCatalogUiLayout(view);assert.equal(valid.boundedScrolls,16);assert.equal(scrolls,16);assert.doesNotThrow(()=>verifyJapanCatalogUiLayout(valid));
  const original=cards[10].getBoundingClientRect;cards[10].getBoundingClientRect=()=>({...original(),top:original().top+80});
  const hole=await readJapanCatalogUiLayout(view);assert(hole.holes>0);assert.throws(()=>verifyJapanCatalogUiLayout(hole),/layout/);cards[10].getBoundingClientRect=original;
  batches[0].children.push({textContent:'',matches:()=>false,getBoundingClientRect:()=>({width:300,height:400})});
  const blank=await readJapanCatalogUiLayout(view);assert.equal(blank.blankChildren,1);assert.throws(()=>verifyJapanCatalogUiLayout(blank),/layout/);
 }finally{for(const [key,descriptor] of Object.entries(saved)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}
});

test('runner refuses legacy or truthy activation before opening any page',async()=>{
 for(const value of [{},{japanNumericCountRequired:true},{japanNumericCountRequired:'true',japanCatalogUiRequired:true}])
  await assert.rejects(runJapanCatalogUiBrowser({report:value}),/catalog_ui_profile/);
});

test('final acceptance rechecks the UI proof at its actual final timestamp',()=>{
 const valid=report();assert.equal(validateJapanBrowserFinalProofs(valid,['japanCatalogUiPassed']),true);
 assert.equal(valid.checks.finalProofValidation.proofs.japanCatalogUiPassed,true);
 const expired=report();expired.checkedAt=new Date(now+30*60_000).toISOString();
 assert.equal(validateJapanBrowserFinalProofs(expired,['japanCatalogUiPassed']),false);
 assert.equal(expired.japanCatalogUiPassed,false);
});

test('first-page failure diagnosis is one fixed request and never follows source refusals or continuations',()=>{
 const evidence={bindingMatched:true,page:1,afterSha256:hash(''),limited:false,received:0,omitted:0,receipts:[]};
 const input={stage:'catalog_ui_power',errorVisible:true,evidence};
 const target=new URL(japanCatalogUiFailureDiagnosticPath(input),'https://avtocena.com');
 assert.equal(target.pathname,'/api/catalog/search');assert.deepEqual(Object.fromEntries(target.searchParams),{market:'japan',make:'Audi',city,powerTo:'160',page:'1',pageSize:'24'});
 for(const override of [{stage:'catalog_ui_aggregate'},{stage:'catalog_ui_append'},{errorVisible:false},
  {evidence:{...evidence,page:2}},{evidence:{...evidence,afterSha256:hash('cursor')}},{evidence:{...evidence,limited:true}},
  {evidence:{...evidence,bindingMatched:false}},{evidence:{...evidence,omitted:1}},
  {evidence:{...evidence,received:1,receipts:[{outcome:'stale',reason:'visitor_restricted'}]}},
  {evidence:{...evidence,received:1,receipts:[{outcome:'fresh'}]}}])assert.equal(japanCatalogUiFailureDiagnosticPath({...input,...override}),null);
});
