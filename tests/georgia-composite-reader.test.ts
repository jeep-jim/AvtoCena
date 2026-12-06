import './helpers/server-only-hook.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {georgiaFixtureInputs,georgiaFixtureId,acceptGeorgiaFixture} from './helpers/georgia-local-reader-fixture.mjs';
import {buildGeorgiaGeneration} from '../scripts/catalog-next/georgia-generation.mjs';
import {searchLocalGeorgia,readLocalGeorgiaOffer,resetLocalGeorgiaReaderForTests,localGeorgiaCounts,carryGeorgiaOfferGuard,georgiaLocalOfferGuard}
  from '../apps/web/lib/catalog/georgia-local-reader';
import {publicOffer} from '../apps/web/lib/catalog/storage';
import {enrichOfferForDisplay} from '../apps/web/lib/catalog/display-enrichment';

const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const digest=(value:unknown)=>hash(JSON.stringify(value));
const sources=['autopapa_georgia_open','myauto_georgia_list'];
const oldAt='2026-11-20T03:00:00.000Z',firstSeen='2026-09-09T03:00:00.000Z';

// Real generation builder, SQL ledgers and query indexes. Only SOURCE.json is
// replaced with the closed composite descriptor to exercise runtime admission
// independently of the controller's separate provider-assembly tests.
async function fixture(t:any,{count=8,composite=true}:{count?:number;composite?:boolean}={}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'georgia-composite-reader-'));
  const args=georgiaFixtureInputs(count);
  for(const rows of [args.normalizedSnapshot.items,args.preparedBatch.offers])for(const row of rows)
    if(row.sourceId===sources[1])Object.assign(row,{updatedAt:oldAt,firstSeenAt:firstSeen,sourceObservedAt:oldAt});
  args.context.receipt.sourceSnapshotSha256=digest(args.normalizedSnapshot);
  args.context.receiptSha256=digest(args.context.receipt);
  args.preparedBatch.contextReceiptSha256=args.context.receiptSha256;
  const generationId='gen_georgia_81_1',outputDirectory=path.join(root,'generations',generationId);
  await fs.mkdir(path.dirname(outputDirectory),{recursive:true});
  const built=await buildGeorgiaGeneration({...args,generationId,outputDirectory});
  const result={...args,...built,root,outputDirectory,sourceDescriptor:structuredClone(built.manifest.source)};
  const old=process.env.CATALOG_GEORGIA_LOCAL_ROOT;process.env.CATALOG_GEORGIA_LOCAL_ROOT=root;
  t.after(async()=>{await resetLocalGeorgiaReaderForTests();await fs.rm(root,{recursive:true,force:true});
    if(old===undefined)delete process.env.CATALOG_GEORGIA_LOCAL_ROOT;else process.env.CATALOG_GEORGIA_LOCAL_ROOT=old;});
  let requests=0;t.mock.method(globalThis,'fetch',async()=>{requests++;throw Error('unexpected_source_or_fx_request');});
  if(composite){
    const original=result.sourceDescriptor,fresh=structuredClone(original.providers[0]);
    fresh.providerReference.sourceRoot+='providers/'+sources[0]+'/';
    const retainedRows=args.normalizedSnapshot.items.filter((row:any)=>row.sourceId===sources[1]);
    const baseline={version:1,kind:'georgia-retained-published-provider-v1',sourceId:sources[1],rowCount:retainedRows.length,
      snapshotUpdatedAt:oldAt,sourceObservedAt:retainedRows.length?oldAt:null,
      availability:retainedRows.length?'published_provider_available':'published_provider_empty',
      publishedManifestSha256:hash('offline published catalog manifest'),publishedMarketEntrySha256:hash('offline Georgia market entry'),
      retainedRowsSha256:digest(retainedRows),objectInventorySha256:hash('offline verified publication object inventory'),
      objectCount:3,verifiedAt:'2026-12-05T00:10:00.000Z',upstreamComplete:false,storageReadbackVerified:true};
    const retained={sourceId:sources[1],status:'retained_previous',sourceCount:retainedRows.length,rawRows:null,pageCount:null,
      paginationProof:null,sourceObservedAt:baseline.sourceObservedAt,snapshotUpdatedAt:baseline.snapshotUpdatedAt,baselineSha256:digest(baseline)};
    result.sourceDescriptor={version:2,kind:'georgia-provider-preserving-source-v2',market:'georgia',sourceRoot:original.sourceRoot,
      sourceIdentity:original.sourceIdentity,collection:{...original.collection,key:original.sourceRoot+'collection.json'},
      sourceCollectionSha:original.sourceCollectionSha,sourceStartedAt:fresh.sourceStartedAt,sourceObservedAt:fresh.sourceObservedAt,
      sourceFinishedAt:fresh.sourceFinishedAt,sourceCount:original.sourceCount,totalPageCount:fresh.pageCount,
      assemblyComplete:true,captureComplete:false,marketCoverageComplete:false,freshSourceIds:[sources[0]],requiredSourceIds:sources,
      providerReferences:[structuredClone(fresh.providerReference)],providers:[fresh,retained],retainedBaseline:baseline,
      paginationProof:{version:2,kind:'georgia-provider-preserving-proof-v2',freshProviderProofSha256:digest(fresh.paginationProof),
        retainedBaselineSha256:retained.baselineSha256,sourceCount:original.sourceCount},publicationAuthority:false,withdrawalAuthority:false};
    Object.assign(result.manifest.reconciliation,{assemblyComplete:true,captureComplete:false,marketCoverageComplete:false,
      retainedInputRows:retainedRows.length,sourceRawRows:fresh.rawRows});
    await reseal(result);
  }else await acceptGeorgiaFixture(root,result);
  return {...result,requests:()=>requests};
}
async function reseal(f:any){
  const bytes=Buffer.from(JSON.stringify(f.sourceDescriptor));
  f.manifest.source=structuredClone(f.sourceDescriptor);
  f.manifest.files.source={name:'SOURCE.json',bytes:bytes.length,sha256:hash(bytes)};
  await fs.chmod(path.join(f.outputDirectory,'SOURCE.json'),0o600);
  await fs.writeFile(path.join(f.outputDirectory,'SOURCE.json'),bytes);
  await fs.chmod(path.join(f.outputDirectory,'SOURCE.json'),0o400);
  const reconciliationBytes=Buffer.from(JSON.stringify(f.manifest.reconciliation));
  f.manifest.files.reconciliation={name:'RECONCILIATION.json',bytes:reconciliationBytes.length,sha256:hash(reconciliationBytes)};
  await fs.chmod(path.join(f.outputDirectory,'RECONCILIATION.json'),0o600);
  await fs.writeFile(path.join(f.outputDirectory,'RECONCILIATION.json'),reconciliationBytes);
  await fs.chmod(path.join(f.outputDirectory,'RECONCILIATION.json'),0o400);
  const manifestBytes=Buffer.from(JSON.stringify(f.manifest));f.manifestSha256=hash(manifestBytes);
  await fs.chmod(path.join(f.outputDirectory,'GENERATION.json'),0o600);
  await fs.writeFile(path.join(f.outputDirectory,'GENERATION.json'),manifestBytes);
  await fs.chmod(path.join(f.outputDirectory,'GENERATION.json'),0o400);
  await acceptGeorgiaFixture(f.root,f);
}
function bindBaseline(source:any){
  source.providers[1].baselineSha256=digest(source.retainedBaseline);
  source.paginationProof.retainedBaselineSha256=source.providers[1].baselineSha256;
}

test('composite Georgia retains MyAuto IDs, original dates and all saved city prices without claiming fresh coverage',async t=>{
  const f=await fixture(t),page=(await searchLocalGeorgia({city:'Москва',pageSize:48}))!;
  assert.equal(page.total,6);assert.deepEqual(new Set(page.items.map((row:any)=>row.id)),new Set([3,4,5,6,7,8].map(georgiaFixtureId)));
  assert.deepEqual(page.preparedGeorgia.sourceCoverage,{mode:'provider_preserving',marketCoverageComplete:false,freshSourceIds:[sources[0]],
    providers:[{sourceId:sources[0],status:'captured_complete',sourceCount:4,sourceObservedAt:'2026-12-05T00:00:00.000Z'},
      {sourceId:sources[1],status:'retained_previous',sourceCount:4,sourceObservedAt:oldAt,snapshotUpdatedAt:oldAt}]});
  for(const n of [4,6,8])for(const city of ['',...f.preparedBatch.deliveryCities]){
    const id=georgiaFixtureId(n),offer=(await readLocalGeorgiaOffer(id,city))!.offer!;
    assert.equal(offer.id,id);assert.equal(offer.sourceId,sources[1]);assert.equal(offer.sourceOfferId,String(n));
    assert.equal(offer.updatedAt,oldAt);assert.equal(offer.firstSeenAt,firstSeen);assert.equal(offer.sourceObservedAt,oldAt);
    const original=f.normalizedSnapshot.items.find((row:any)=>row.id===id)!;
    assert.equal(offer.sourcePrice,original.sourcePrice);assert.equal(offer.sourceCurrency,original.sourceCurrency);
    const prices=f.preparedBatch.cityPrices[id],expected=city?prices.values[city]:prices.baseRub;
    assert.equal(offer.preparedGeorgiaCalculation.calculation.totalRub,expected);
    assert.deepEqual(offer.preparedGeorgiaCityPrices.values,prices.values);
  }
  assert.equal(Object.values((await localGeorgiaCounts())!.counts).reduce((sum:number,value:any)=>sum+value,0),6);
  const serialized=JSON.stringify(page.preparedGeorgia);
  for(const value of ['catalog/market-rebuild','publishedManifestSha256','retainedRowsSha256','objectInventorySha256'])assert(!serialized.includes(value));
  page.preparedGeorgia.sourceCoverage!.providers[1].sourceObservedAt='forged';
  assert.equal((await searchLocalGeorgia())!.preparedGeorgia.sourceCoverage!.providers[1].sourceObservedAt,oldAt);
  assert.equal(f.requests(),0);
});

test('retained MyAuto timestamps survive list, public DTO, detail and enrichment and cannot change when carrying a trusted guard',async t=>{
  const f=await fixture(t),id=georgiaFixtureId(4),list=(await searchLocalGeorgia({pageSize:48}))!.items.find((row:any)=>row.id===id)!;
  const full=(await readLocalGeorgiaOffer(id,'Москва'))!.offer!,require=createRequire(import.meta.url);
  require('react').cache=(fn:any)=>fn;require('next/cache').unstable_cache=(fn:any)=>fn;
  const {readOfferDetailForPage}=await import('../apps/web/lib/catalog/offer-page-data');
  const {resolveOfferDisplay}=await import('../apps/web/lib/catalog/offer-display-data');
  const detail=await readOfferDetailForPage(id,true,{market:'georgia',city:'Москва',preparedCut:f.manifest.generationId});
  assert.equal(detail.prepared,true);assert(detail.offer);
  const display=await resolveOfferDisplay(detail.offer),dto=publicOffer(full);
  for(const row of [list,full,dto,detail.offer,display.offer,display.raw,await enrichOfferForDisplay(full)]){
    assert.equal(row.updatedAt,oldAt);assert.equal(row.firstSeenAt,firstSeen);assert.equal((row as any).sourceObservedAt,oldAt);
    assert(georgiaLocalOfferGuard(row));georgiaLocalOfferGuard(row)!();
  }
  for(const field of ['updatedAt','firstSeenAt','sourceObservedAt'])await t.test(field,async()=>{
    assert.throws(()=>carryGeorgiaOfferGuard(full,{...full,[field]:f.manifest.sourceObservedAt}),/georgia_local_carried_source_dates_changed/);
    const removed={...full};delete removed[field];
    assert.throws(()=>carryGeorgiaOfferGuard(full,removed),/georgia_local_carried_source_dates_changed/);
  });
  assert.equal(f.requests(),0);
});

test('composite Georgia leaves an unproved common MyAuto observation null and binds aggregate time only to fresh AutoPapa',async t=>{
  const f=await fixture(t),source=f.sourceDescriptor;
  source.retainedBaseline.sourceObservedAt=null;source.providers[1].sourceObservedAt=null;
  bindBaseline(source);await reseal(f);
  const page=(await searchLocalGeorgia())!;
  assert.equal(page.preparedGeorgia.sourceObservedAt,source.providers[0].sourceObservedAt);
  assert.equal(page.preparedGeorgia.sourceCoverage!.providers[1].sourceObservedAt,null);
  assert.equal(page.preparedGeorgia.sourceCoverage!.providers[1].snapshotUpdatedAt,oldAt);
  const offer=(await readLocalGeorgiaOffer(georgiaFixtureId(4)))!.offer!;
  assert.equal(offer.updatedAt,oldAt);assert.equal(offer.firstSeenAt,firstSeen);assert.equal(offer.sourceObservedAt,oldAt);
  assert.equal(offer.sourcePrice,10000);assert.equal(offer.sourceCurrency,'USD');assert.equal(f.requests(),0);
});

test('composite Georgia accepts only the proved published empty or absent retained-provider cases',async t=>{
  for(const availability of ['published_provider_empty','published_georgia_absent'])await t.test(availability,async t=>{
    const f=await fixture(t,{count:1}),source=f.sourceDescriptor;
    if(availability==='published_georgia_absent'){
      Object.assign(source.retainedBaseline,{availability,publishedMarketEntrySha256:null,snapshotUpdatedAt:null});
      source.providers[1].snapshotUpdatedAt=null;bindBaseline(source);await reseal(f);
    }
    const page=(await searchLocalGeorgia())!;assert.equal(page.total,0);
    assert.equal(page.preparedGeorgia.sourceCoverage!.providers[1].sourceCount,0);
    assert.equal(page.preparedGeorgia.sourceCoverage!.providers[1].sourceObservedAt,null);
    assert.equal(f.requests(),0);
  });
});

test('composite Georgia rejects missing, changed or fabricated retained publication evidence after checksums are resealed',async t=>{
  const cases:[string,(source:any)=>void][]=[
    ['missing baseline',source=>{delete source.retainedBaseline;}],
    ['changed baseline bytes',source=>{source.retainedBaseline.publishedManifestSha256='f'.repeat(64);}],
    ['missing published manifest proof',source=>{delete source.retainedBaseline.publishedManifestSha256;bindBaseline(source);}],
    ['missing inventory proof',source=>{delete source.retainedBaseline.objectInventorySha256;bindBaseline(source);}],
    ['unverified storage',source=>{source.retainedBaseline.storageReadbackVerified=false;bindBaseline(source);}],
    ['claimed upstream completeness',source=>{source.retainedBaseline.upstreamComplete=true;bindBaseline(source);}],
    ['fabricated published absence',source=>{source.retainedBaseline.availability='published_georgia_absent';bindBaseline(source);}],
    ['invented capture completion',source=>{source.captureComplete=true;}],
    ['invented whole-market coverage',source=>{source.marketCoverageComplete=true;}],
    ['missing completed assembly',source=>{source.assemblyComplete=false;}],
    ['invented MyAuto freshness',source=>{source.freshSourceIds.push(sources[1]);}],
    ['retained source date replaced with fresh date',source=>{source.providers[1].sourceObservedAt=source.sourceObservedAt;}],
    ['retained rows changed',source=>{source.providers[1].sourceCount++;}],
    ['retained status promoted',source=>{source.providers[1].status='captured_complete';}],
    ['retained fake pagination',source=>{source.providers[1].pageCount=1;}],
    ['future retained observation',source=>{source.retainedBaseline.sourceObservedAt='2026-12-06T00:00:00.000Z';
      source.providers[1].sourceObservedAt=source.retainedBaseline.sourceObservedAt;bindBaseline(source);}],
    ['future retained snapshot',source=>{source.retainedBaseline.snapshotUpdatedAt='2026-12-06T00:00:00.000Z';
      source.providers[1].snapshotUpdatedAt=source.retainedBaseline.snapshotUpdatedAt;bindBaseline(source);}],
    ['aggregate baseline hash changed',source=>{source.paginationProof.retainedBaselineSha256='f'.repeat(64);}],
    ['unexpected source authority',source=>{source.withdrawalAuthority=true;}],
  ];
  for(const [name,change] of cases)await t.test(name,async t=>{
    const f=await fixture(t);change(f.sourceDescriptor);await reseal(f);
    await assert.rejects(searchLocalGeorgia(),/georgia_local_(?:manifest|composite_)/);assert.equal(f.requests(),0);
  });
});

test('composite Georgia rejects an unproved fresh AutoPapa chain, altered reference or retained dates in fresh chronology',async t=>{
  const cases:[string,(source:any)=>void][]=[
    ['missing terminal page',source=>{source.providers[0].paginationProof.terminalPagerProven=false;
      source.paginationProof.freshProviderProofSha256=digest(source.providers[0].paginationProof);}],
    ['source proof hash mismatch',source=>{source.paginationProof.freshProviderProofSha256='f'.repeat(64);}],
    ['changed native owner',source=>{source.providerReferences[0].identity.revision='f'.repeat(40);}],
    ['wrong aggregate dates',source=>{source.sourceStartedAt=oldAt;}],
    ['invented total pages',source=>{source.totalPageCount++;}],
    ['fake second provider reference',source=>{source.providerReferences.push({...source.providerReferences[0],sourceId:sources[1]});}],
  ];
  for(const [name,change] of cases)await t.test(name,async t=>{
    const f=await fixture(t);change(f.sourceDescriptor);await reseal(f);
    await assert.rejects(searchLocalGeorgia(),/georgia_local_composite_/);assert.equal(f.requests(),0);
  });
});

test('composite Georgia binds the native AutoPapa v2 terminal proof and separates retained rows from new raw rows',async t=>{
  const f=await fixture(t),source=f.sourceDescriptor,proof=source.providers[0].paginationProof;
  Object.assign(proof,{kind:'autopapa-observed-next-chain-proof-v2',requestCount:1,highestAdvertisedPage:1,terminalReachedAllAdvertisedPages:true});
  source.paginationProof.freshProviderProofSha256=digest(proof);await reseal(f);
  assert.equal((await searchLocalGeorgia())!.total,6);
  assert.equal(f.manifest.reconciliation.sourceRawRows,6);assert.equal(f.manifest.reconciliation.retainedInputRows,4);
  assert.equal(f.manifest.sourceRows,8,'retained inputs are counted without relabelling them as fresh raw rows');
  await resetLocalGeorgiaReaderForTests();proof.highestAdvertisedPage=2;
  source.paginationProof.freshProviderProofSha256=digest(proof);await reseal(f);
  await assert.rejects(searchLocalGeorgia(),/georgia_local_composite_fresh_terminal/);
  proof.highestAdvertisedPage=1;source.paginationProof.freshProviderProofSha256=digest(proof);
  f.manifest.reconciliation.retainedInputRows=0;await reseal(f);
  await assert.rejects(searchLocalGeorgia(),/georgia_local_composite_reconciliation/);
  f.manifest.reconciliation.retainedInputRows=4;f.manifest.reconciliation.captureComplete=true;await reseal(f);
  await assert.rejects(searchLocalGeorgia(),/georgia_local_composite_reconciliation/);assert.equal(f.requests(),0);
});

test('composite Georgia cannot fabricate a nonempty retained row digest for an empty published provider',async t=>{
  const f=await fixture(t,{count:1});f.sourceDescriptor.retainedBaseline.retainedRowsSha256=hash('different rows');
  bindBaseline(f.sourceDescriptor);await reseal(f);
  await assert.rejects(searchLocalGeorgia(),/georgia_local_composite_retained_empty_hash/);assert.equal(f.requests(),0);
});

test('original v1 Georgia still requires both providers complete and keeps its original API shape',async t=>{
  const f=await fixture(t,{composite:false}),page=(await searchLocalGeorgia())!;
  assert.equal(page.total,6);assert.equal(Object.hasOwn(page.preparedGeorgia,'sourceCoverage'),false);
  await resetLocalGeorgiaReaderForTests();f.sourceDescriptor.providers[1].status='retained_previous';await reseal(f);
  await assert.rejects(searchLocalGeorgia(),/georgia_local_source_binding/);assert.equal(f.requests(),0);
});
